// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/ChargeForm.tsx: put something the guest took on their bill:
 * where it came from (kitchen, bar, laundry, services), what it was, and the
 * price.
 *
 * Why: Anthony, 2026-12-16 (HOTEL-OPS.md item 2): whatever a guest takes
 * is recorded against them, and check out waits until it is paid. Pick,
 * never type, except the price: each area offers what it usually sells,
 * and Other types anything else.
 *
 * Never: put one thing on twice for one tap (the window waits; the database
 * refuses the same thing at the same price by the same person within 30
 * seconds). It asks "Add it?" first, in the window in the middle.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { currencySymbol, formatPrice, parsePrice } from '@amara/shared'
import { addCharge, AREAS, USUAL, type Area } from '@/lib/stays/charges'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  stayId: string
  guestName: string
  currency: string
  onDone: (line: string) => void
  onCancel: () => void
}

export function ChargeForm({ db, stayId, guestName, currency, onDone, onCancel }: Props) {
  const [area, setArea] = useState<Area>('kitchen')
  const [what, setWhat] = useState('')
  const [other, setOther] = useState(false)
  const [amount, setAmount] = useState('')
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. Check what was typed, then ask "Add it?" ===========================
  type Ready = { what: string; minor: number; line: string }
  const [ready, setReady] = useState<Ready | null>(null)

  function save(event: React.FormEvent) {
    event.preventDefault()
    const name = what.replace(/\s+/g, ' ').trim()
    if (!name) return setProblem('Please pick what it was.')
    const minor = parsePrice(amount)
    if (typeof minor === 'string') return setProblem(minor)
    if (!minor) return setProblem('Please type the price.')
    setProblem(null)
    setReady({ what: name, minor, line: `${name}, ${formatPrice(minor, currency)}` })
  }

  // ===== 2. Add it, once =======================================================
  async function add(r: Ready): Promise<string | null> {
    return (await addCharge(db, stayId, r.what, area, r.minor)).problem
  }

  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

  return (
    <form onSubmit={save} noValidate aria-label="Add to the bill">
      <h3 className={styles.subTitle}>Add to the bill</h3>
      <span className={styles.label} id="charge-from">
        From
      </span>
      <div className={styles.choices} role="group" aria-labelledby="charge-from">
        {AREAS.map((a) => (
          <button
            key={a.key}
            type="button"
            aria-pressed={area === a.key}
            className={chip(area === a.key)}
            onClick={() => {
              setArea(a.key)
              if (!other) setWhat('')
            }}
          >
            {a.label}
          </button>
        ))}
      </div>
      <span className={styles.label} id="charge-what">
        What it was
      </span>
      <div className={styles.choices} role="group" aria-labelledby="charge-what">
        {USUAL[area].map((x) => (
          <button
            key={x}
            type="button"
            aria-pressed={!other && what === x}
            className={chip(!other && what === x)}
            onClick={() => {
              setOther(false)
              setWhat(x)
            }}
          >
            {x}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={other}
          className={chip(other)}
          onClick={() => {
            setOther(true)
            setWhat('')
          }}
        >
          Other
        </button>
      </div>
      {other && (
        <input
          className={styles.field}
          aria-label="Type what it was"
          value={what}
          maxLength={60}
          placeholder="Pepper soup"
          autoFocus
          onChange={(e) => setWhat(e.target.value)}
        />
      )}
      <label className={styles.label} htmlFor="charge-amount">
        Price ({currencySymbol(currency).trim()})
      </label>
      <input
        id="charge-amount"
        className={styles.field}
        inputMode="decimal"
        value={amount}
        maxLength={14}
        placeholder="12000"
        onChange={(e) => setAmount(e.target.value)}
      />
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.windowActions}>
        <button type="button" className={styles.link} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={styles.primary}>
          Add to the bill
        </button>
      </div>
      {ready && (
        <ConfirmWindow
          title={`Add ${ready.line}?`}
          why={`It goes on ${guestName}’s bill, in your name, and is paid before check out.`}
          action="Add it"
          doing="Adding…"
          run={() => add(ready)}
          onDone={() => {
            const r = ready
            setReady(null)
            onDone(`${r.line} added to the bill.`)
          }}
          onCancel={() => setReady(null)}
        />
      )}
    </form>
  )
}
