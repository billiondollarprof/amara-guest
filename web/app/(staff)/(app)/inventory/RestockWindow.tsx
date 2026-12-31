// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory/RestockWindow.tsx: the list to ask the store for, already filled:
 * for each drink, the usual level less what is there. A number may be changed,
 * and 0 leaves the drink out.
 *
 * Why: Anthony's rule of 2026-12-14: supply only the difference.
 *
 * Never: move any stock. The number changes when the bar says it arrived.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { givenBy, packWords, toUsual } from '@amara/shared'
import { askStore, WAITS, type StockItem } from '@/lib/inventory/data'
import { FloatingWindow } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import styles from './inventory.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  items: StockItem[]
  onClose: () => void
  onSent: (words: string) => void
}

export function RestockWindow({ db, venueId, items, onClose, onSent }: Props) {
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(items.map((i) => [i.id, String(toUsual(i.here, i.usual, i) / givenBy(i))])),
  )
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const lines = items
    .map((i) => ({ item_id: i.id, amount: Number(amounts[i.id] || 0) * givenBy(i) }))
    .filter((l) => l.amount > 0)

  async function send() {
    if (busy) return
    setBusy(true)
    setProblem(null)
    const answer = await askStore(db, venueId, lines)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSent(
      answer.data.waits
        ? WAITS.ask
        : `Sent to the store: ${lines.length} ${lines.length === 1 ? 'drink' : 'drinks'}.`,
    )
  }

  return (
    <FloatingWindow
      title="Restock the bar"
      why="Filled in for you: what brings each drink back to its usual level."
      busy={busy}
      onClose={onClose}
    >
      <ul className={styles.ask}>
        {items.map((i) => (
          <li key={i.id}>
            <label htmlFor={`ask-${i.id}`}>
              <span className={styles.name}>{i.name}</span>
              <span className={styles.note}>
                {packWords(Number(amounts[i.id] || 0) * givenBy(i), i)}
              </span>
            </label>
            <input
              id={`ask-${i.id}`}
              className={panels.field}
              inputMode="numeric"
              value={amounts[i.id]}
              onChange={(e) =>
                setAmounts({ ...amounts, [i.id]: e.target.value.replace(/\D/g, '').slice(0, 5) })
              }
            />
          </li>
        ))}
      </ul>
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
          disabled={busy || lines.length === 0}
          onClick={() => void send()}
        >
          {busy ? 'Sending…' : 'Send to the store'}
        </button>
      </div>
    </FloatingWindow>
  )
}
