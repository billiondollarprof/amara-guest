// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * TransferForm.tsx: give an unpaid booked room to a walk-in tonight,
 * inside the booking's window (BOOKINGS-AND-BILLS.md section 3). The
 * walk-in's name, phone, meal times and what they pay now; then a
 * confirm window naming whose booking is let go.
 *
 * Why: Anthony, 2026-12-16: "Booked, unpaid" with "transfer this room to
 * another guest", showing the booker's name. A paid booking keeps its room.
 *
 * Never: offer it for a booking with money on it (the database refuses it
 * too); check the walk-in in twice on a double tap.
 */
'use client'

import { useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '@amara/shared'
import type { Booking } from '@/lib/bookings/data'
import { transferBooking } from '@/lib/bookings/money'
import type { CheckedIn } from '@/lib/stays/data'
import { nudgeTvs } from '@/lib/stays/nudge'
import type { Venue } from '@/lib/venues/data'
import {
  MEALS,
  mealProblem,
  mealsToSend,
  openMeals,
  rememberedMeals,
  rememberMeals,
} from '@/lib/venues/meals'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { MealTimes } from '../details/MealTimes'
import { PayFields, readPay, type Pay } from './PayFields'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  booking: Booking
  roomNumber: string
  onDone: (name: string, phone: string | null, done: CheckedIn) => void
  onCancel: () => void
}

export function TransferForm({ db, venue, booking, roomNumber, onDone, onCancel }: Props) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const open = openMeals(venue)
  const [meals, setMeals] = useState(() => rememberedMeals(venue.id))
  const [pay, setPay] = useState<Pay>({ amount: '', method: null })
  const [problem, setProblem] = useState<string | null>(null)
  type Ready = { name: string; minor: number; method: NonNullable<Pay['method']> }
  const [ready, setReady] = useState<Ready | null>(null)
  // The check in, kept until the confirm window closes.
  const made = useRef<CheckedIn | null>(null)

  // ===== 1. Check the answers, then ask =====================================
  function next(event: React.FormEvent) {
    event.preventDefault()
    const tidy = name.trim().replace(/\s+/g, ' ')
    if (!tidy) return setProblem('Please give the guest’s name.')
    for (const m of MEALS.filter((x) => open.some((o) => o.key === x.key))) {
      const wrong = mealProblem(m.label, meals[m.key] ?? { from: '', to: '' }, m.pastMidnight)
      if (wrong) return setProblem(wrong)
    }
    const money = readPay(pay)
    if (typeof money === 'string') return setProblem(money)
    setProblem(null)
    setReady({ name: tidy, minor: money.minor, method: money.method! })
  }

  // ===== 2. Transfer, once ==================================================
  async function go(r: Ready): Promise<string | null> {
    const typed = mealsToSend(venue, meals)
    const answer = await transferBooking(db, booking.id, r.name, phone, typed, r.minor, r.method)
    if (answer.problem !== null) return answer.problem
    nudgeTvs(db, venue.id)
    rememberMeals(venue.id, typed)
    made.current = answer.data
    return null
  }

  return (
    <form onSubmit={next} noValidate aria-label="Give the room to a walk-in">
      <h3 className={styles.subTitle}>Give {roomNumber} to a walk-in</h3>
      <p className={styles.quiet}>
        {booking.guest_name} has paid nothing, so the room can go to another guest tonight.
      </p>
      <label className={styles.label} htmlFor="transfer-name">
        Guest’s name
      </label>
      <input
        id="transfer-name"
        className={styles.field}
        value={name}
        maxLength={80}
        autoComplete="off"
        autoFocus
        onChange={(e) => setName(e.target.value)}
      />
      <label className={styles.label} htmlFor="transfer-phone">
        WhatsApp number (so we know them next time)
      </label>
      <input
        id="transfer-phone"
        className={styles.field}
        value={phone}
        type="tel"
        inputMode="tel"
        maxLength={24}
        autoComplete="off"
        placeholder="0803 123 4567"
        onChange={(e) => setPhone(e.target.value)}
      />
      {open.length > 0 && (
        <MealTimes
          meals={open.map((m) => m.key)}
          times={meals}
          idPrefix="transfer-"
          onChange={setMeals}
        />
      )}
      <PayFields
        idPrefix="transfer-pay-"
        currency={venue.currency}
        pay={pay}
        amountLabel="Paid now"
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
          Check in
        </button>
      </div>
      {ready && (
        <ConfirmWindow
          title={`Give ${roomNumber} to ${ready.name}?`}
          why={`${ready.name} is checked in, paying ${formatPrice(ready.minor, venue.currency)}. ${booking.guest_name}’s booking is let go, and kept on record as passed to a walk-in.`}
          action="Check in"
          doing="Checking in…"
          run={() => go(ready)}
          onDone={() => made.current && onDone(ready.name, phone.trim() || null, made.current)}
          onCancel={() => setReady(null)}
        />
      )}
    </form>
  )
}
