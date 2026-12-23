// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/DiscountForm.tsx: a discount on the bill, on the Take a payment
 * page. Two boxes: type a percent and the amount shows; type an amount and
 * the percent shows. One discount per stay; a new one replaces the old.
 *
 * Why: Anthony, 2026-12-23: "They'll just type in the 10, and then the system
 * automatically works out the amount... Or if they put an amount, the system
 * automatically works out the percent." No coupon names or codes: a hotel
 * runs those somewhere else. Money, so the PIN follows.
 *
 * Never: work the sum out here (shared/src/bill.ts does); give a discount
 * without the PIN, or one bigger than the bill.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  amountToPercent,
  currencySymbol,
  formatPrice,
  parsePrice,
  percentToAmount,
  priceForEditing,
  withCommas,
} from '@amara/shared'
import { clearDiscount, setDiscount } from '@/lib/stays/discount'
import { PinWindow } from '@/lib/ui/PinWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'
import type { GuestInHouse } from './useInHouse'

type Props = {
  db: SupabaseClient
  stay: GuestInHouse['stay']
  // The nights and charges, which the percent is of.
  subtotalMinor: number
  currency: string
  // Saved or taken off: the bill loads again.
  // Something is typed and not applied yet, so a payment waits for it.
  onTyping: (typing: boolean) => void
  onDone: () => Promise<void> | void
}

type Ready = { kind: 'percent' | 'amount'; value: number; line: string }

// "10" or "7.5" as a number, or null.
function readPercent(typed: string): number | null {
  const tidy = typed.replace(/[\s%]/g, '')
  return /^\d{1,3}(\.\d)?$/.test(tidy) ? Number(tidy) : null
}

export function DiscountForm({ db, stay, subtotalMinor, currency, onTyping, onDone }: Props) {
  const given = stay.discount_kind !== null && stay.discount_value !== null
  const start = !given
    ? { percent: '', amount: '' }
    : stay.discount_kind === 'percent'
      ? {
          percent: String(stay.discount_value),
          amount: withCommas(
            priceForEditing(percentToAmount(subtotalMinor, stay.discount_value ?? 0)),
          ),
        }
      : {
          percent: String(amountToPercent(subtotalMinor, stay.discount_value ?? 0)),
          amount: withCommas(priceForEditing(stay.discount_value)),
        }
  const [percent, setPercent] = useState(start.percent)
  const [amount, setAmount] = useState(start.amount)
  // Which box was typed in: that one is what the guest was promised.
  const [typed, setTyped] = useState<'percent' | 'amount' | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [ready, setReady] = useState<Ready | null>(null)
  const [removing, setRemoving] = useState(false)

  // Apply appears once something is typed, and comes into sight with it.
  const waiting = typed !== null && (percent !== '' || amount !== '')
  const apply = useRef<HTMLButtonElement | null>(null)
  useEffect(() => {
    if (waiting) apply.current?.scrollIntoView({ block: 'nearest' })
  }, [waiting])

  // ===== 1. One box fills the other ============================================
  function typePercent(next: string) {
    setTyped('percent')
    setProblem(null)
    setPercent(next)
    onTyping(next.trim() !== '')
    const n = readPercent(next)
    setAmount(n === null ? '' : withCommas(priceForEditing(percentToAmount(subtotalMinor, n))))
  }
  function typeAmount(next: string) {
    setTyped('amount')
    setProblem(null)
    setAmount(next)
    onTyping(next.trim() !== '')
    const minor = parsePrice(next)
    setPercent(typeof minor === 'number' ? String(amountToPercent(subtotalMinor, minor)) : '')
  }

  // ===== 2. Check it, then ask for the PIN =====================================
  function save(event: React.FormEvent) {
    event.preventDefault()
    const off = (what: string) => `${what} off the bill`
    if (typed === 'percent') {
      const n = readPercent(percent)
      if (n === null || n <= 0 || n > 100) return setProblem('Please type a percent up to 100.')
      const comes = percentToAmount(subtotalMinor, n)
      const line = off(`${n}%, ${formatPrice(comes, currency)},`)
      // The database keeps whole percents; 7.5% is kept as what it comes to.
      return setReady(
        Number.isInteger(n)
          ? { kind: 'percent', value: n, line }
          : { kind: 'amount', value: comes, line },
      )
    }
    const minor = parsePrice(amount)
    if (typeof minor === 'string') return setProblem(minor)
    if (!minor) return setProblem('Please type a percent or an amount.')
    if (minor > subtotalMinor)
      return setProblem(`The bill is only ${formatPrice(subtotalMinor, currency)}.`)
    setReady({ kind: 'amount', value: minor, line: off(formatPrice(minor, currency)) })
  }

  return (
    <form onSubmit={save} noValidate aria-label="Discount">
      <h3 className={styles.subTitle}>Discount</h3>
      <div className={own.pair}>
        <div>
          <label className={styles.label} htmlFor="discount-percent">
            Percent (%)
          </label>
          <input
            id="discount-percent"
            className={styles.field}
            inputMode="decimal"
            value={percent}
            maxLength={5}
            placeholder="10"
            onChange={(e) => typePercent(e.target.value)}
          />
        </div>
        <div>
          <label className={styles.label} htmlFor="discount-amount">
            Amount ({currencySymbol(currency).trim()})
          </label>
          <input
            id="discount-amount"
            className={styles.field}
            inputMode="decimal"
            value={amount}
            maxLength={14}
            placeholder="5000"
            onChange={(e) => typeAmount(e.target.value)}
          />
        </div>
      </div>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={own.lineActions}>
        {waiting && (
          <button ref={apply} type="submit" className={`${styles.link} ${own.inSight}`}>
            Apply the discount
          </button>
        )}
        {given && !typed && (
          <button type="button" className={styles.link} onClick={() => setRemoving(true)}>
            Remove the discount
          </button>
        )}
      </div>
      {ready && (
        <PinWindow
          title={`Take ${ready.line}?`}
          why={`It is given to ${stay.guest.name} in your name, and logged.`}
          action="Apply it"
          doing="Saving…"
          run={async (pin) =>
            (await setDiscount(db, stay.id, ready.kind, ready.value, pin)).problem
          }
          onDone={() => {
            setReady(null)
            void onDone()
          }}
          onCancel={() => setReady(null)}
        />
      )}
      {removing && (
        <PinWindow
          title="Take the discount off the bill?"
          why="What is owed goes back up."
          action="Take it off"
          doing="Removing…"
          danger
          run={async (pin) => (await clearDiscount(db, stay.id, pin)).problem}
          onDone={() => {
            setRemoving(false)
            void onDone()
          }}
          onCancel={() => setRemoving(false)}
        />
      )}
    </form>
  )
}
