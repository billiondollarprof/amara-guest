// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory/InventoryPanel.tsx: what the bar, or the store, holds. What is running low comes
 * first with one button to ask the store, then every drink with how many are
 * left. Tap one for its sum: started with, received, sold, wasted.
 *
 * Why: Anthony, 2026-12-14 (OPEN 36): before supplying, the storekeeper sees
 * what was sold and what should be left, and gives only the difference.
 *
 * Never: let a number be typed over here. Stock changes by a sale, a
 * delivery, waste or a count, each with a name on it.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { countOf, plural, stockState, toUsual } from '@amara/shared'
import { listStock, type StockItem, type StockPlace } from '@/lib/inventory/data'
import { Cut } from '@/lib/ui/Cut'
import panels from '@/lib/ui/panels.module.css'
import { useAuth } from '@/lib/auth/session'
import { clearCount, readCount, type Count, type CountOwner } from '@/lib/inventory/count-draft'
import { onSent, onWaiting } from '@/lib/offline/waiting'
import type { Draft } from '@/lib/drafts/drafts'
import { CountPanel } from './CountPanel'
import { DraftWindow } from './DraftWindow'
import { ItemWindow } from './ItemWindow'
import { ReceiveWindow } from './ReceiveWindow'
import { RestockWindow } from './RestockWindow'
import styles from './inventory.module.css'

type Props = { db: SupabaseClient; venueId: string; zone: string; place: StockPlace }

export function InventoryPanel({ db, venueId, zone, place }: Props) {
  const store = place === 'store'
  const [items, setItems] = useState<StockItem[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [open, setOpen] = useState<StockItem | null>(null)
  const [asking, setAsking] = useState(false)
  // What is being counted now: everything here, or the one drink tapped.
  const [counting, setCounting] = useState<string[] | null>(null)
  // A count left halfway, and whether they are being asked about it.
  const { userId } = useAuth()
  const [draft, setDraft] = useState<Draft<Count> | null>(null)
  const [askingDraft, setAskingDraft] = useState(false)
  const owner: CountOwner = { userId: userId ?? '', venueId, place }
  const [said, setSaid] = useState<string | null>(null)

  // ===== 1. Load =============================================================
  const load = useCallback(async () => {
    const answer = await listStock(db, venueId, place)
    setProblem(answer.problem)
    if (answer.data) setItems(answer.data)
  }, [db, venueId, place])
  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])
  // Something that waited for the network went in, or came back.
  useEffect(() => onSent(() => void load()), [load])
  const findDraft = useCallback(
    () => setDraft(readCount({ userId: userId ?? '', venueId, place })),
    [userId, venueId, place],
  )
  useEffect(() => {
    void Promise.resolve().then(findDraft)
    // A count that was not taken comes back as a draft.
    return onWaiting(findDraft)
  }, [findDraft])

  if (!items)
    return problem ? (
      <p className={panels.problem} role="alert">
        {problem}{' '}
        <button type="button" className={panels.link} onClick={() => void load()}>
          Try again
        </button>
      </p>
    ) : (
      <p className={panels.quiet}>Loading the stock…</p>
    )

  // ===== 2. Counting takes the whole screen ==================================
  if (counting)
    return (
      <CountPanel
        db={db}
        owner={owner}
        items={items.filter((i) => counting.includes(i.id))}
        onClose={() => {
          setCounting(null)
          findDraft()
        }}
        onReload={load}
        onSaved={(words) => {
          setCounting(null)
          setSaid(words)
          findDraft()
          void load()
        }}
      />
    )

  // Drinks on the draft that are still here.
  const halfway = draft ? items.filter((i) => countOf(draft.value[i.id], i) !== null).length : 0
  function countAll() {
    setAskingDraft(false)
    setSaid(null)
    setCounting(items?.map((i) => i.id) ?? null)
  }

  // ===== 3. What is short ====================================================
  const short = items.filter((i) => toUsual(i.here, i.usual, i) > 0)
  const low = items.filter((i) => stockState(i.here, i.usual) !== 'fine')
  const sections = [...new Set(items.map((i) => i.section))]
  return (
    <>
      <section className={panels.panel} aria-label={store ? 'Receive' : 'Restock'}>
        <h2 className={panels.panelTitle}>
          {low.length ? `${low.length} running low` : 'Nothing is running low'}
        </h2>
        {low.length > 0 && <p className={panels.lead}>{low.map((i) => i.name).join(', ')}.</p>}
        <div className={styles.jobs}>
          <button
            type="button"
            className={`${panels.primary} ${styles.main}`}
            disabled={!store && short.length === 0}
            onClick={() => setAsking(true)}
          >
            {store ? 'Receive stock' : 'Restock'}
          </button>
          <button
            type="button"
            className={panels.choice}
            disabled={items.length === 0}
            onClick={() => (halfway ? setAskingDraft(true) : countAll())}
          >
            Count
          </button>
          <button type="button" className={panels.choice}>
            Waste
          </button>
        </div>
        {halfway > 0 && (
          <p className={styles.halfway}>
            Count not finished: {halfway} of {items.length}, saved as a draft.
          </p>
        )}
        {said && (
          <p className={panels.saved} role="status">
            {said}
          </p>
        )}
      </section>

      {/* ===== 4. Everything here ============================================ */}
      <section className={panels.panel} aria-label={`In the ${place}`}>
        <h2 className={panels.panelTitle}>
          In the {place} ({items.length})
        </h2>
        {sections.map((section) => (
          <div key={section}>
            <p className={panels.floor}>{section}</p>
            <ul className={styles.list}>
              {items
                .filter((i) => i.section === section)
                .map((i) => (
                  <li key={i.id}>
                    <button type="button" className={styles.item} onClick={() => setOpen(i)}>
                      <Level item={i} gone={store ? 'Given out' : 'Sold'} />
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        ))}
      </section>
      {open && (
        <ItemWindow
          item={open}
          place={place}
          zone={zone}
          onClose={() => setOpen(null)}
          onCount={() => {
            setSaid(null)
            setCounting([open.id])
            setOpen(null)
          }}
        />
      )}
      {askingDraft && draft && (
        <DraftWindow
          draft={draft}
          items={items}
          zone={zone}
          onContinue={countAll}
          onAfresh={() => {
            clearCount(owner)
            setDraft(null)
            countAll()
          }}
          onClose={() => setAskingDraft(false)}
        />
      )}
      {asking && store && (
        <ReceiveWindow
          db={db}
          venueId={venueId}
          items={items}
          onClose={() => setAsking(false)}
          onSaved={(words) => {
            setAsking(false)
            setSaid(words)
            void load()
          }}
        />
      )}
      {asking && !store && (
        <RestockWindow
          db={db}
          venueId={venueId}
          items={short}
          onClose={() => setAsking(false)}
          onSent={(words) => {
            setAsking(false)
            setSaid(words)
          }}
        />
      )}
    </>
  )
}

// ===== 5. One drink: its name, how full it is, and how many are left =========
function Level({ item, gone }: { item: StockItem; gone: string }) {
  const state = stockState(item.here, item.usual)
  const full = Math.min(100, Math.max(0, item.usual ? (item.here / item.usual) * 100 : 0))
  return (
    <>
      <span className={styles.main}>
        <Cut className={styles.name}>{item.name}</Cut>
        <span className={styles.track} aria-hidden="true">
          <span
            className={`${styles.fill} ${state === 'fine' ? '' : styles.fillLow}`}
            style={{ width: `${full}%` }}
          />
        </span>
        <span className={styles.note}>
          {gone} {item.sold}
          {state !== 'fine' && (
            <strong className={styles.low}>{state === 'low' ? 'Low' : 'Finished'}</strong>
          )}
        </span>
      </span>
      <span className={styles.left}>
        <span className={styles.number}>{Math.max(0, item.here)}</span>
        <span className={styles.of}>
          of {item.usual} {plural(item.unit)}
        </span>
      </span>
    </>
  )
}
