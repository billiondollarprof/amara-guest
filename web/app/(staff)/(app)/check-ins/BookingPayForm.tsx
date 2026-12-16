// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * BookingPayForm.tsx: take a payment on a booking before the guest comes,
 * inside the booking's window (BOOKINGS-AND-BILLS.md section 2). The
 * amount starts at what is still to pay; "Take it?" asks first.
 *
 * Why: a booking is held by what is paid on it, under the hotel's rule.
 * The money moves to the guest's bill when they check in.
 *
 * Never: send it twice for one tap (the window waits; the database refuses
 * the same amount by the same person within 3 minutes).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice, priceForEditing } from '@amara/shared'
import type { Booking } from '@/lib/bookings/data'
import { payBooking } from '@/lib/bookings/money'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { PayFields, readPay, type Pay } from './PayFields'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  booking: Booking
  currency: string
  owing: number | null
  onDone: (line: string) => void
  onCancel: () => void
}

export function BookingPayForm({ db, booking, currency, owing, onDone, onCancel }: Props) {
  const [pay, setPay] = useState<Pay>({
    amount: owing ? priceForEditing(owing) : '',
    method: null,
  })
  const [problem, setProblem] = useState<string | null>(null)
  type Ready = { minor: number; method: NonNullable<Pay['method']>; line: string }
  const [ready, setReady] = useState<Ready | null>(null)

  function next(event: React.FormEvent) {
    event.preventDefault()
    const money = readPay(pay)
    if (typeof money === 'string') return setProblem(money)
    setProblem(null)
    const how = money.method === 'pos' ? 'POS' : money.method!
    setReady({
      minor: money.minor,
      method: money.method!,
      line: `${formatPrice(money.minor, currency)} by ${how}`,
    })
  }

  return (
    <form onSubmit={next} noValidate aria-label="Take a payment on the booking">
      <h3 className={styles.subTitle}>Take a payment</h3>
      <PayFields
        idPrefix="booking-pay-"
        currency={currency}
        pay={pay}
        amountLabel="Amount"
        owing={owing}
        onChange={(p) => {
          setProblem(null)
          setPay(p)
        }}
      />
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.windowActions}>
        <button type="button" className={styles.link} onClick={onCancel}>
          Back
        </button>
        <button type="submit" className={styles.primary}>
          Record payment
        </button>
      </div>
      {ready && (
        <ConfirmWindow
          title={`Take ${ready.line}?`}
          why={`It is kept on ${booking.guest_name}’s booking, in your name, and moves to their bill when they check in.`}
          action="Take it"
          doing="Taking…"
          run={async () => (await payBooking(db, booking.id, ready.minor, ready.method)).problem}
          onDone={() => onDone(`${ready.line} taken on ${booking.guest_name}’s booking.`)}
          onCancel={() => setReady(null)}
        />
      )}
    </form>
  )
}
