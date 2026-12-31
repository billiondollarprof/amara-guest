// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory/CountPanel.tsx: counting what is really there. Every drink with an
 * empty box; crates and bottles, or bottles and shots, are typed apart. Then
 * one window shows what is short before anything is saved.
 *
 * Why: Anthony, 2026-12-14: 500 out, 450 sold, 50 should be left; a count is
 * how a missing one is found. Studied: the pharmacy app's stock count, which
 * shows the difference before Confirm. It fills the boxes in with the app's
 * numbers; here they start empty, so a number is typed because somebody
 * looked at the shelf.
 *
 * Every number is kept as a draft as it is typed (lib/inventory/count-draft.ts),
 * so a refresh, a closed app or an order in between loses nothing.
 *
 * Never: treat an empty box as 0; save without the window that shows the gap;
 * lose what was typed because a drink was sold in the meantime.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { bundle, countOf, gapWords, isPoured, packWords, plural, type Typed } from '@amara/shared'
import { keepCount, readCount, type Count, type CountOwner } from '@/lib/inventory/count-draft'
import { MOVED, saveCount, WAITS, type StockItem } from '@/lib/inventory/data'
import { Cut } from '@/lib/ui/Cut'
import { FloatingWindow } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import styles from './count.module.css'

type Props = {
  db: SupabaseClient
  owner: CountOwner
  items: StockItem[]
  onClose: () => void
  onReload: () => Promise<void>
  onSaved: (words: string) => void
}
const big = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

export function CountPanel({ db, owner, items, onClose, onReload, onSaved }: Props) {
  const { venueId, place } = owner
  const [typed, setTyped] = useState<Count>(() => readCount(owner)?.value ?? {})
  // False when the device would not keep the draft: then nothing says it did.
  const [kept, setKept] = useState(true)
  const [leaving, setLeaving] = useState(false)
  const [checking, setChecking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const top = useRef<HTMLElement>(null)
  useEffect(() => {
    // In its own line: scrollIntoView can answer something, and an effect must not.
    void top.current?.scrollIntoView({ block: 'start' })
  }, [])

  // ===== 1. What has been counted ============================================
  // Sold or received since it was typed: that number is old, so it is not counted.
  const moved = items.filter(
    (i) => countOf(typed[i.id], i) !== null && typed[i.id]?.seen !== i.here,
  )
  const isOld = (item: StockItem) => moved.includes(item)
  const lines = items.flatMap((item) => {
    const entry = typed[item.id]
    const counted = countOf(entry, item)
    return !entry || counted === null || isOld(item) ? [] : [{ item, counted, seen: entry.seen }]
  })
  const gaps = lines.filter((l) => l.counted !== Math.max(0, l.seen))
  const missed = items.filter((i) => !lines.some((l) => l.item.id === i.id))
  const same = lines.length - gaps.length
  const sections = [...new Set(items.map((i) => i.section))]

  function type(item: StockItem, part: keyof Typed, words: string) {
    const digits = words.replace(/\D/g, '').slice(0, 4)
    const before = isOld(item) ? undefined : typed[item.id]
    keep({
      ...typed,
      [item.id]: { packs: '', loose: '', ...before, [part]: digits, seen: item.here },
    })
  }
  function keep(next: Count) {
    setKept(keepCount(owner, next))
    setTyped(next)
  }
  // Only what was on this screen: counting one drink leaves the others.
  function clear() {
    const mine = new Set(items.map((i) => i.id))
    keep(Object.fromEntries(Object.entries(typed).filter(([id]) => !mine.has(id))))
  }

  // ===== 2. Save =============================================================
  async function save() {
    if (busy) return
    setBusy(true)
    setProblem(null)
    const answer = await saveCount(
      db,
      venueId,
      place,
      lines.map((l) => ({ item_id: l.item.id, seen: l.seen, counted: l.counted })),
      Object.fromEntries(lines.map((l) => [l.item.id, typed[l.item.id]])),
    )
    if (answer.problem === MOVED) await onReload()
    setBusy(false)
    if (answer.problem === MOVED) return setChecking(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    clear()
    if (answer.data.waits) return onSaved(WAITS.count)
    onSaved(
      `Count saved: ${lines.length} ${lines.length === 1 ? 'drink' : 'drinks'}, ${
        gaps.length ? `${gaps.length} not as expected` : 'all as expected'
      }.`,
    )
  }

  // ===== 3. The list =========================================================
  return (
    <section ref={top} className={`${panels.panel} ${styles.count}`} aria-label="Count">
      <h2 className={panels.panelTitle}>
        {items.length === 1 ? `Count ${items[0]?.name}` : `Count the ${place}`}
      </h2>
      <p className={panels.lead}>
        {items.length === 1
          ? 'Type what you see on the shelf.'
          : 'Type what you see on the shelf. Leave a box empty if you are not counting that drink.'}
      </p>
      {sections.map((section) => (
        <div key={section}>
          {items.length > 1 && <p className={panels.floor}>{section}</p>}
          <ul className={styles.rows}>
            {items
              .filter((i) => i.section === section)
              .map((item) => {
                const b = bundle(item)
                const again = isOld(item)
                const entry = again ? undefined : typed[item.id]
                const box = (part: keyof Typed, word: string) => (
                  <label className={styles.box}>
                    <input
                      className={panels.field}
                      inputMode="numeric"
                      autoComplete="off"
                      aria-label={`${item.name}, ${word}`}
                      value={entry?.[part] ?? ''}
                      onChange={(e) => type(item, part, e.target.value)}
                    />
                    <span>{big(word)}</span>
                  </label>
                )
                return (
                  <li key={item.id} className={again ? styles.recount : undefined}>
                    <span className={styles.about}>
                      <Cut className={styles.name}>{item.name}</Cut>
                      {b && (
                        <span className={styles.hint}>
                          {b.size} {isPoured(item) && `${plural(item.unit)} `}to a {b.word}
                        </span>
                      )}
                      {again && (
                        <span className={styles.again}>
                          It was {packWords(countOf(typed[item.id], item) ?? 0, item)}. Count this
                          again
                        </span>
                      )}
                    </span>
                    {b && box('packs', plural(b.word))}
                    {box('loose', plural(item.unit))}
                  </li>
                )
              })}
          </ul>
        </div>
      ))}

      {moved.length > 0 && (
        <p className={panels.problem} role="alert">
          {moved.map((i) => i.name).join(', ')} {moved.length === 1 ? 'was' : 'were'} sold or came
          in while you were counting. Count {moved.length === 1 ? 'it' : 'them'} again. The rest is
          kept.
        </p>
      )}
      <div className={styles.foot}>
        <button
          type="button"
          className={panels.link}
          onClick={() => (lines.length + moved.length ? setLeaving(true) : onClose())}
        >
          Cancel
        </button>
        {items.length > 1 && (
          <span className={styles.done} role="status">
            {lines.length} of {items.length}
            <span> counted</span>
          </span>
        )}
        <button
          type="button"
          className={panels.primary}
          disabled={lines.length === 0}
          onClick={() => {
            setProblem(null)
            setChecking(true)
          }}
        >
          Check
        </button>
      </div>

      {kept && lines.length > 0 && (
        <p className={styles.draft}>Saved as a draft on this device. You can finish it later.</p>
      )}

      {/* ===== 4. What is short, before it is saved ========================== */}
      {checking && (
        <FloatingWindow
          title={
            gaps.length === 0
              ? 'All as expected'
              : `${gaps.length} ${gaps.length === 1 ? 'drink is' : 'drinks are'} not as expected`
          }
          why="Saving puts your name on this count."
          busy={busy}
          onClose={() => setChecking(false)}
        >
          {gaps.length > 0 && (
            <ul className={styles.gaps}>
              {gaps.map((l) => (
                <li key={l.item.id}>
                  <strong className={styles.name}>{l.item.name}</strong>
                  <strong className={l.counted < l.seen ? styles.short : styles.more}>
                    {gapWords(Math.max(0, l.seen), l.counted, l.item)}
                  </strong>
                  <span className={styles.hint}>
                    Should be {packWords(Math.max(0, l.seen), l.item)}
                    <br />
                    Counted {packWords(l.counted, l.item)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {gaps.length > 0 && same > 0 && (
            <p className={styles.same}>
              The other {same === 1 ? 'one is' : `${same} are`} as expected.
            </p>
          )}
          {missed.length > 0 && (
            <p className={styles.same}>
              Not counted:{' '}
              {missed
                .slice(0, 3)
                .map((i) => i.name)
                .join(', ')}
              {missed.length > 3 && ` and ${missed.length - 3} more`}.
            </p>
          )}
          {problem && (
            <p className={panels.problem} role="alert">
              {problem}
            </p>
          )}
          <div className={`${panels.windowActions} ${styles.go}`}>
            <button
              type="button"
              className={panels.link}
              disabled={busy}
              onClick={() => setChecking(false)}
            >
              Go back
            </button>
            <button
              type="button"
              className={panels.primary}
              disabled={busy}
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : 'Save the count'}
            </button>
          </div>
        </FloatingWindow>
      )}

      {/* ===== 5. Leaving with numbers typed ================================= */}
      {leaving && (
        <FloatingWindow
          title="Stop counting?"
          why="Keep what you typed as a draft and finish it later, or delete it."
          onClose={() => setLeaving(false)}
        >
          <div className={`${panels.windowActions} ${styles.go}`}>
            <button
              type="button"
              className={panels.link}
              onClick={() => {
                clear()
                onClose()
              }}
            >
              Delete
            </button>
            <button type="button" className={panels.primary} onClick={onClose}>
              Keep as a draft
            </button>
          </div>
        </FloatingWindow>
      )}
    </section>
  )
}
