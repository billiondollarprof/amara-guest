// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/PaymentForm.tsx: take one payment: how much, and how it was
 * paid. The front desk's goes on the whole bill (PayPage.tsx); the kitchen's
 * and the bar's own windows use it for their own sales only.
 *
 * Why: pick, never type, except the amount. The amount starts at what is
 * still to pay on the bill, so a full payment is one tap. There is no
 * extra to pick here: Add to the bill does that (Anthony, 2026-12-23).
 *
 * Never: send a payment twice for one tap (the window waits; the database
 * refuses the same amount by the same person within 3 minutes). It asks
 * "Take it?" first, in the window in the middle (HOTEL-OPS.md item 1).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { currencySymbol, formatPrice, parsePrice, priceForEditing } from '@amara/shared'
import type { Job } from '@/lib/menu/departments'
import { payDepartment } from '@/lib/orders/data'
import { METHODS, recordPayment, type Method } from '@/lib/stays/payments'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  stayId: string
  currency: string
  // What is still to pay on the bill, to start the amount at.
  suggestMinor: number | null
  // A department taking its own money. Without it, the payment is the bill's.
  only?: { job: Job; name: string }
  onDone: (line: string) => void
  onCancel: () => void
}

export function PaymentForm({ db, stayId, currency, suggestMinor, only, onDone, onCancel }: Props) {
  const [amount, setAmount] = useState(suggestMinor ? priceForEditing(suggestMinor) : '')
  const [method, setMethod] = useState<Method | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. Check what was typed, then ask "Take it?" (HOTEL-OPS.md item 1) ====
  type Ready = { minor: number; method: Method; line: string }
  const [ready, setReady] = useState<Ready | null>(null)

  function save(event: React.FormEvent) {
    event.preventDefault()
    const minor = parsePrice(amount)
    if (typeof minor === 'string') return setProblem(minor)
    if (!minor) return setProblem('Please type how much was paid.')
    if (!method) return setProblem('Please pick how it was paid.')
    setProblem(null)
    const how = METHODS.find((m) => m.key === method)?.label ?? ''
    const by = how.toLowerCase() === 'pos' ? 'POS' : how.toLowerCase()
    setReady({
      minor,
      method,
      line: `${formatPrice(minor, currency)} by ${by}`,
    })
  }

  // ===== 2. Take it, once ======================================================
  async function take(r: Ready): Promise<string | null> {
    const answer = only
      ? await payDepartment(db, stayId, only.job, r.minor, r.method)
      : await recordPayment(db, stayId, r.minor, r.method, 'room', null)
    return answer.problem
  }

  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

  return (
    <form onSubmit={save} noValidate aria-label="Take a payment">
      <h3 className={styles.subTitle}>{only ? 'Take a payment' : 'Payment'}</h3>
      <label className={styles.label} htmlFor="pay-amount">
        Amount ({currencySymbol(currency).trim()})
      </label>
      <input
        id="pay-amount"
        className={styles.field}
        inputMode="decimal"
        value={amount}
        maxLength={14}
        placeholder="45000"
        onChange={(e) => setAmount(e.target.value)}
      />
      <span className={styles.label} id="pay-how">
        Paid with
      </span>
      <div className={styles.choices} role="group" aria-labelledby="pay-how">
        {METHODS.map((m) => (
          <button
            key={m.key}
            type="button"
            aria-pressed={method === m.key}
            className={chip(method === m.key)}
            onClick={() => setMethod(m.key)}
          >
            {m.label}
          </button>
        ))}
      </div>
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
          Record payment
        </button>
      </div>
      {ready && (
        <ConfirmWindow
          title={`Take ${ready.line}?`}
          why={
            only
              ? `It goes on the guest’s bill as paid to the ${only.name}, in your name.`
              : 'It goes on the guest’s bill as paid, in your name.'
          }
          action="Take it"
          doing="Taking…"
          run={() => take(ready)}
          onDone={() => {
            const r = ready
            setReady(null)
            onDone(`${r.line} recorded.`)
          }}
          onCancel={() => setReady(null)}
        />
      )}
    </form>
  )
}
