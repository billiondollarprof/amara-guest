// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * PayFields.tsx: how much, and how it was paid, inside a window that takes
 * or gives back money (check in, a payment on a booking, a transfer, a
 * refund). The amount starts at what is still to pay, so a full payment is
 * one tap.
 *
 * Why: the same two questions in five places; one piece, so they read
 * alike everywhere (pick, never type, except the amount).
 *
 * Never: decide the amount itself. readPay only checks what was typed.
 */
'use client'

import { currencySymbol, formatPrice, parsePrice } from '@amara/shared'
import { METHODS, type Method } from '@/lib/stays/payments'
import styles from '@/lib/ui/panels.module.css'

export type Pay = { amount: string; method: Method | null }

type Props = {
  idPrefix: string
  currency: string
  pay: Pay
  // The label over the amount, e.g. "Paid now" or "Refund".
  amountLabel: string
  // What is still to pay, shown under the label when there is a price.
  owing?: number | null
  // The amount is set (a refund of all of it): shown, not typed.
  fixed?: boolean
  // Over the methods: "Paid by", or "Given back by" for a refund.
  howLabel?: string
  onChange: (next: Pay) => void
}

// The amount in kobo and the method, or a sentence saying what is missing.
// allowNone: a blank or 0 amount is allowed (a paid booking arriving, or
// no refund); the method is then not asked.
export function readPay(
  pay: Pay,
  allowNone = false,
): { minor: number; method: Method | null } | string {
  const minor = parsePrice(pay.amount)
  if (typeof minor === 'string') return 'Please type the amount as a number, such as 45000.'
  if (!minor) return allowNone ? { minor: 0, method: null } : 'Please type how much was paid.'
  if (!pay.method) return 'Please pick how it was paid.'
  return { minor, method: pay.method }
}

export function PayFields(props: Props) {
  const { idPrefix, currency, pay, amountLabel, owing, fixed = false, onChange } = props
  const howLabel = props.howLabel ?? 'Paid by'
  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`
  return (
    <>
      <label className={styles.label} htmlFor={`${idPrefix}amount`}>
        {amountLabel} ({currencySymbol(currency).trim()})
      </label>
      {owing !== undefined && owing !== null && owing > 0 && (
        <p className={styles.quiet}>Still to pay: {formatPrice(owing, currency)}</p>
      )}
      <input
        id={`${idPrefix}amount`}
        className={styles.field}
        inputMode="decimal"
        value={pay.amount}
        maxLength={14}
        placeholder="45000"
        autoComplete="off"
        readOnly={fixed}
        onChange={(e) => onChange({ ...pay, amount: e.target.value })}
      />
      <span className={styles.label} id={`${idPrefix}how`}>
        {howLabel}
      </span>
      <div className={styles.choices} role="group" aria-labelledby={`${idPrefix}how`}>
        {METHODS.map((m) => (
          <button
            key={m.key}
            type="button"
            aria-pressed={pay.method === m.key}
            className={chip(pay.method === m.key)}
            onClick={() => onChange({ ...pay, method: m.key })}
          >
            {m.label}
          </button>
        ))}
      </div>
    </>
  )
}
