// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/PaymentForm.tsx: take one payment: how much, how it was paid,
 * and whether it is for the room or an extra (and which extra).
 *
 * Why: pick, never type, except the amount. The amount starts at what is
 * still to pay for the room, so a full payment is one tap.
 *
 * Never: send a payment twice for one tap (the button waits; the database
 * refuses the same amount by the same person within 3 minutes).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { currencySymbol, formatPrice, parsePrice, priceForEditing } from '@amara/shared'
import {
  METHODS,
  recordPayment,
  USUAL_EXTRAS,
  type Method,
  type Purpose,
} from '@/lib/stays/payments'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  stayId: string
  currency: string
  // What is still to pay for the room, to start the amount at.
  suggestMinor: number | null
  onDone: (line: string) => void
  onCancel: () => void
}

export function PaymentForm({ db, stayId, currency, suggestMinor, onDone, onCancel }: Props) {
  const [amount, setAmount] = useState(suggestMinor ? priceForEditing(suggestMinor) : '')
  const [method, setMethod] = useState<Method | null>(null)
  const [purpose, setPurpose] = useState<Purpose>('room')
  const [extra, setExtra] = useState('')
  const [otherExtra, setOtherExtra] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const minor = parsePrice(amount)
    if (typeof minor === 'string') return setProblem(minor)
    if (!minor) return setProblem('Please type how much was paid.')
    if (!method) return setProblem('Please pick how it was paid.')
    const note = extra.replace(/\s+/g, ' ').trim()
    if (purpose === 'extra' && !note) return setProblem('Please pick what the extra was for.')
    setBusy(true)
    setProblem(null)
    const answer = await recordPayment(
      db,
      stayId,
      minor,
      method,
      purpose,
      purpose === 'extra' ? note : null,
    )
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    const how = METHODS.find((m) => m.key === method)?.label ?? ''
    onDone(
      `${formatPrice(minor, currency)} by ${how.toLowerCase() === 'pos' ? 'POS' : how.toLowerCase()} recorded${purpose === 'extra' ? ` for ${note}` : ''}.`,
    )
  }

  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

  return (
    <form onSubmit={save} noValidate aria-label="Take a payment">
      <h3 className={styles.subTitle}>Take a payment</h3>
      <span className={styles.label} id="pay-for">
        For
      </span>
      <div className={styles.choices} role="group" aria-labelledby="pay-for">
        <button
          type="button"
          aria-pressed={purpose === 'room'}
          className={chip(purpose === 'room')}
          onClick={() => setPurpose('room')}
        >
          The room
        </button>
        <button
          type="button"
          aria-pressed={purpose === 'extra'}
          className={chip(purpose === 'extra')}
          onClick={() => {
            setPurpose('extra')
            if (amount === priceForEditing(suggestMinor)) setAmount('')
          }}
        >
          An extra
        </button>
      </div>
      {purpose === 'extra' && (
        <>
          <span className={styles.label} id="extra-for">
            What the extra was for
          </span>
          <div className={styles.choices} role="group" aria-labelledby="extra-for">
            {USUAL_EXTRAS.map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={!otherExtra && extra === x}
                className={chip(!otherExtra && extra === x)}
                onClick={() => {
                  setOtherExtra(false)
                  setExtra(x)
                }}
              >
                {x}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={otherExtra}
              className={chip(otherExtra)}
              onClick={() => {
                setOtherExtra(true)
                setExtra('')
              }}
            >
              Other
            </button>
          </div>
          {otherExtra && (
            <input
              className={styles.field}
              aria-label="What the extra was for"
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
        Paid by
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
        <button type="button" className={styles.link} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={styles.primary} disabled={busy}>
          {busy ? 'Recording…' : 'Record payment'}
        </button>
      </div>
    </form>
  )
}
