// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory/ReceiveWindow.tsx: what came into the store. Pick the drink, say
 * how it came and how many. A drink that is new is set up here once.
 *
 * Why: Anthony, 2026-12-30: as the pharmacy app does it, "they'll be asked how
 * many ... is in a card", then never again.
 *
 * Never: save before the total, in words, is on the screen.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isPoured, packWords, plural, unitWords } from '@amara/shared'
import { receiveStock, WAITS, type StockItem } from '@/lib/inventory/data'
import { FloatingWindow } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import { Pick } from '@/lib/ui/Pick'
import { emptyDrink, NewDrink, setUp, type Draft } from './NewDrink'
import styles from './inventory.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  items: StockItem[]
  onClose: () => void
  onSaved: (words: string) => void
}
type Way = 'one' | 'crate' | 'carton'
const NEW = 'new'
const whole = (words: string) => Number(words || 0)
export const digits = (words: string, most: number) => words.replace(/\D/g, '').slice(0, most)

export function ReceiveWindow({ db, venueId, items, onClose, onSaved }: Props) {
  const [picked, setPicked] = useState('')
  const [draft, setDraft] = useState<Draft>(emptyDrink)
  const [way, setWay] = useState<Way>('one')
  const [count, setCount] = useState('')
  const [inCase, setInCase] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. The drink: one we have, or a new one =============================
  const known = items.find((i) => i.id === picked)
  const fresh = picked === NEW ? setUp(draft, items) : null
  const drink = known ?? fresh
  const poured = drink ? isPoured(drink) : false
  const one = drink ? (poured ? 'bottle' : drink.unit) : 'bottle'

  // ===== 2. How it came ======================================================
  // A known drink has its own word, crate or carton, and its size.
  const knownCase = known?.case_size
    ? { word: known.case_word ?? 'carton', size: known.case_size }
    : null
  const ways: { value: Way; label: string }[] = [
    { value: 'one', label: capital(plural(one)) },
    ...(knownCase
      ? [{ value: knownCase.word, label: capital(plural(knownCase.word)) }]
      : ([
          { value: 'crate', label: 'Crates' },
          { value: 'carton', label: 'Cartons' },
        ] as const)),
  ]
  const caseSize = way === 'one' ? 1 : (knownCase?.size ?? whole(inCase))
  const ones = whole(count) * caseSize
  const amount = drink ? ones * (poured ? drink.pack_size : 1) : 0

  function choose(id: string) {
    setPicked(id)
    setWay('one')
    setCount('')
    setInCase('')
    setProblem(null)
  }

  // ===== 3. Save =============================================================
  async function save() {
    if (busy || !drink || amount < 1) return
    setBusy(true)
    setProblem(null)
    const answer = await receiveStock(
      db,
      venueId,
      {
        item_id: known?.id ?? null,
        fresh,
        amount,
        case_word: way === 'one' ? null : way,
        case_size: way === 'one' ? null : caseSize,
      },
      `${drink.name}, ${inWords()}`,
    )
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSaved(answer.data.waits ? WAITS.receive : `${drink.name}: ${inWords()} received.`)
  }
  const inWords = () =>
    drink ? (poured ? packWords(amount, drink) : unitWords(amount, drink)) : ''

  // ===== 4. The window =======================================================
  return (
    <FloatingWindow title="Receive stock" busy={busy} onClose={onClose}>
      <div className={styles.form}>
        <label className={panels.label} htmlFor="receive-item">
          What came in?
        </label>
        <select
          id="receive-item"
          className={panels.field}
          value={picked}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="" disabled>
            Pick a drink
          </option>
          <option value={NEW}>+ A new drink</option>
          {items.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
        {picked === NEW && <NewDrink draft={draft} items={items} onChange={setDraft} />}

        {drink && (
          <>
            <p className={panels.label} id="receive-way">
              How did it come?
            </p>
            <Pick
              options={ways}
              value={way}
              onPick={setWay}
              labelledBy="receive-way"
              kind="radio"
            />
            <div className={styles.pair}>
              <div>
                <label className={panels.label} htmlFor="receive-count">
                  How many {plural(way === 'one' ? one : way)}?
                </label>
                <input
                  id="receive-count"
                  className={panels.field}
                  inputMode="numeric"
                  value={count}
                  onChange={(e) => setCount(digits(e.target.value, 4))}
                />
              </div>
              {way !== 'one' && !knownCase && (
                <div>
                  <label className={panels.label} htmlFor="receive-case">
                    {capital(plural(one))} in one {way}?
                  </label>
                  <input
                    id="receive-case"
                    className={panels.field}
                    inputMode="numeric"
                    value={inCase}
                    onChange={(e) => setInCase(digits(e.target.value, 3))}
                  />
                </div>
              )}
            </div>
          </>
        )}
        {drink && amount > 0 && (
          <p className={styles.coming} role="status">
            <strong>
              {ones.toLocaleString('en-GB')} {ones === 1 ? one : plural(one)}
            </strong>
            {poured && <span>{unitWords(amount, drink)}</span>}
          </p>
        )}
      </div>
      {problem && (
        <p className={panels.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={panels.windowActions}>
        <button type="button" className={panels.link} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={panels.primary}
          disabled={busy || amount < 1}
          onClick={() => void save()}
        >
          {busy ? 'Saving…' : 'Add to the store'}
        </button>
      </div>
    </FloatingWindow>
  )
}
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)
