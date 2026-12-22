// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/PaymentForm.tsx: take one payment: how much, how it was paid,
 * and what it is for: the bill, what the kitchen or the bar sold, or an
 * extra paid on the spot. The kitchen's own window uses it too, for its own
 * sales only.
 *
 * Why: pick, never type, except the amount. The amount starts at what is
 * still to pay on the bill, so a full payment is one tap.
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
import { METHODS, recordPayment, USUAL_EXTRAS, type Method } from '@/lib/stays/payments'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

type Props = {
  db: SupabaseClient
  stayId: string
  currency: string
  // What is still to pay on the bill, to start the amount at.
  suggestMinor: number | null
  // The departments still owed something, each with how much.
  departments?: { job: Job; name: string; owedMinor: number }[]
  // A department taking its own money: no other choice is offered.
  only?: Job
  onDone: (line: string) => void
  onCancel: () => void
}

// 'room' is the bill, 'extra' is paid on the spot, or a department's sales.
type For = 'room' | 'extra' | Job

export function PaymentForm({
  db,
  stayId,
  currency,
  suggestMinor,
  departments = [],
  only,
  onDone,
  onCancel,
}: Props) {
  const [amount, setAmount] = useState(suggestMinor ? priceForEditing(suggestMinor) : '')
  const [method, setMethod] = useState<Method | null>(null)
  const [purpose, setPurpose] = useState<For>(only ?? 'room')
  const [extra, setExtra] = useState('')
  const [otherExtra, setOtherExtra] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. Check what was typed, then ask "Take it?" (HOTEL-OPS.md item 1) ====
  type Ready = { minor: number; method: Method; note: string | null; line: string }
  const [ready, setReady] = useState<Ready | null>(null)

  function save(event: React.FormEvent) {
    event.preventDefault()
    const minor = parsePrice(amount)
    if (typeof minor === 'string') return setProblem(minor)
    if (!minor) return setProblem('Please type how much was paid.')
    if (!method) return setProblem('Please pick how it was paid.')
    const note = extra.replace(/\s+/g, ' ').trim()
    if (purpose === 'extra' && !note) return setProblem('Please pick what the extra was for.')
    setProblem(null)
    const how = METHODS.find((m) => m.key === method)?.label ?? ''
    const by = how.toLowerCase() === 'pos' ? 'POS' : how.toLowerCase()
    setReady({
      minor,
      method,
      note: purpose === 'extra' ? note : null,
      line: `${formatPrice(minor, currency)} by ${by}`,
    })
  }

  // ===== 2. Take it, once ======================================================
  async function take(r: Ready): Promise<string | null> {
    const answer =
      purpose === 'room' || purpose === 'extra'
        ? await recordPayment(db, stayId, r.minor, r.method, purpose, r.note)
        : await payDepartment(db, stayId, purpose, r.minor, r.method)
    return answer.problem
  }

  // What each choice comes to, to start the amount at.
  const sale = departments.find((d) => d.job === purpose)
  function pick(next: For) {
    setPurpose(next)
    setProblem(null)
    const owed =
      next === 'extra'
        ? null
        : next === 'room'
          ? suggestMinor
          : (departments.find((d) => d.job === next)?.owedMinor ?? null)
    setAmount(owed ? priceForEditing(owed) : '')
  }
  const choices: { key: For; label: string }[] = [
    { key: 'room', label: 'The bill' },
    ...departments.map((d) => ({ key: d.job, label: `${d.name} only` })),
    { key: 'extra', label: 'An extra' },
  ]

  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

  return (
    <form onSubmit={save} noValidate aria-label="Take a payment">
      <h3 className={styles.subTitle}>Take a payment</h3>
      {!only && (
        <>
          <span className={styles.label} id="pay-for">
            For
          </span>
          <div className={styles.choices} role="group" aria-labelledby="pay-for">
            {choices.map((c) => (
              <button
                key={c.key}
                type="button"
                aria-pressed={purpose === c.key}
                className={chip(purpose === c.key)}
                onClick={() => pick(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </>
      )}
      {purpose === 'extra' && (
        <>
          <label className={styles.label} htmlFor="extra-for">
            What the extra was for
          </label>
          <select
            id="extra-for"
            className={styles.field}
            value={otherExtra ? 'other' : extra}
            onChange={(e) => {
              setOtherExtra(e.target.value === 'other')
              setExtra(e.target.value === 'other' ? '' : e.target.value)
            }}
          >
            <option value="" disabled>
              Pick one
            </option>
            {USUAL_EXTRAS.map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
            <option value="other">Other</option>
          </select>
          {otherExtra && (
            <input
              className={`${styles.field} ${own.otherDay}`}
              aria-label="Type what the extra was for"
              value={extra}
              maxLength={120}
              placeholder="Airport pickup"
              autoFocus
              onChange={(e) => setExtra(e.target.value)}
            />
          )}
        </>
      )}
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
            ready.note
              ? `It goes on the guest’s bill as paid for ${ready.note}, in your name.`
              : sale
                ? `It goes on the guest’s bill as paid to the ${sale.name}, in your name.`
                : 'It goes on the guest’s bill as paid, in your name.'
          }
          action="Take it"
          doing="Taking…"
          run={() => take(ready)}
          onDone={() => {
            const r = ready
            setReady(null)
            onDone(`${r.line} recorded${r.note ? ` for ${r.note}` : ''}.`)
          }}
          onCancel={() => setReady(null)}
        />
      )}
    </form>
  )
}
