// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/DiscountForm.tsx: give a guest a coupon: its name, then a percent
 * or an amount off the bill. One coupon per stay; a new one replaces the old.
 *
 * Why: Anthony, 2026-12-22: a place for a discount in case the hotel offers a
 * coupon, so the front desk can apply it. Money, so the PIN follows.
 *
 * Never: work the sum out here (the bill does, from shared/src/bill.ts); give
 * a discount without the PIN.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { currencySymbol, formatPrice, parsePrice } from '@amara/shared'
import { setDiscount } from '@/lib/stays/discount'
import { PinWindow } from '@/lib/ui/PinWindow'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  stayId: string
  guestName: string
  currency: string
  onDone: (line: string) => void
  onCancel: () => void
}

type Ready = { kind: 'percent' | 'amount'; value: number; note: string; line: string }

export function DiscountForm({ db, stayId, guestName, currency, onDone, onCancel }: Props) {
  const [note, setNote] = useState('')
  const [kind, setKind] = useState<'percent' | 'amount'>('percent')
  const [value, setValue] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [ready, setReady] = useState<Ready | null>(null)

  function save(event: React.FormEvent) {
    event.preventDefault()
    const name = note.replace(/\s+/g, ' ').trim()
    if (!name) return setProblem('Please give the coupon a name.')
    if (kind === 'percent') {
      const n = Number(value)
      if (!/^\d{1,3}$/.test(value.trim()) || n < 1 || n > 100)
        return setProblem('Please give a percent from 1 to 100.')
      setProblem(null)
      return setReady({ kind, value: n, note: name, line: `${name}, ${n}% off` })
    }
    const minor = parsePrice(value)
    if (typeof minor === 'string') return setProblem(minor)
    if (!minor) return setProblem('Please type the amount.')
    setProblem(null)
    setReady({
      kind,
      value: minor,
      note: name,
      line: `${name}, ${formatPrice(minor, currency)} off`,
    })
  }

  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

  return (
    <form onSubmit={save} noValidate aria-label="Give a discount">
      <h3 className={styles.subTitle}>Give a discount</h3>
      <label className={styles.label} htmlFor="discount-note">
        Coupon
      </label>
      <input
        id="discount-note"
        className={styles.field}
        value={note}
        maxLength={40}
        placeholder="Welcome back"
        onChange={(e) => setNote(e.target.value)}
      />
      <span className={styles.label} id="discount-kind">
        Take off
      </span>
      <div className={styles.choices} role="group" aria-labelledby="discount-kind">
        <button
          type="button"
          aria-pressed={kind === 'percent'}
          className={chip(kind === 'percent')}
          onClick={() => setKind('percent')}
        >
          A percent
        </button>
        <button
          type="button"
          aria-pressed={kind === 'amount'}
          className={chip(kind === 'amount')}
          onClick={() => setKind('amount')}
        >
          An amount
        </button>
      </div>
      <label className={styles.label} htmlFor="discount-value">
        {kind === 'percent' ? 'Percent' : `Amount (${currencySymbol(currency).trim()})`}
      </label>
      <input
        id="discount-value"
        className={styles.field}
        inputMode="decimal"
        value={value}
        maxLength={14}
        placeholder={kind === 'percent' ? '10' : '5000'}
        onChange={(e) => setValue(e.target.value)}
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
          Give the discount
        </button>
      </div>
      {ready && (
        <PinWindow
          title={`Give ${guestName} ${ready.line}?`}
          why="It comes off the bill, in your name, and is logged. A coupon already on the bill is replaced."
          action="Give the discount"
          doing="Saving…"
          run={async (pin) =>
            (await setDiscount(db, stayId, ready.kind, ready.value, ready.note, pin)).problem
          }
          onDone={() => {
            const r = ready
            setReady(null)
            onDone(`${r.line}, given.`)
          }}
          onCancel={() => setReady(null)}
        />
      )}
    </form>
  )
}
