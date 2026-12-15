// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * BookingWindow.tsx: the floating window for one booking (BUILD B.2). On a
 * day the booking holds, Check in with one tap: nothing is typed again, the
 * guest and room come from the booking, and the checkout day is the day it
 * ends. From here the booking can also be changed or cancelled.
 *
 * Why: Anthony, 2026-12-15: "On arrival the front desk taps Check in on
 * the booking, because everything is already filled in." Cancelling asks
 * first, in the same floating window (Rhema's rule, 2026-12-02).
 *
 * Never: check in twice for a double tap (the button waits, and the
 * database refuses a booking already checked in); show Check in on a day
 * the booking does not hold.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { nightsWords } from '@amara/shared'
import { cancelBooking, checkInBooking, type Booking } from '@/lib/bookings/data'
import { nudgeTvs } from '@/lib/stays/nudge'
import type { CheckedIn } from '@/lib/stays/data'
import type { Venue } from '@/lib/venues/data'
import {
  MEALS,
  mealProblem,
  mealsToSend,
  openMeals,
  rememberedMeals,
  rememberMeals,
} from '@/lib/venues/meals'
import { MealTimes } from '../details/MealTimes'
import { arrivingWords } from './BookingForm'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  booking: Booking
  roomNumber: string
  today: string
  canDesk: boolean
  onCheckedIn: (done: CheckedIn) => void
  onChange: () => void
  onCancelled: () => void
  onClose: () => void
}

export function BookingWindow(props: Props) {
  const { db, venue, booking, roomNumber, today, canDesk, onClose } = props
  const due = booking.arrives_on <= today && booking.leaves_on > today
  const open = openMeals(venue)
  const [meals, setMeals] = useState(() => rememberedMeals(venue.id))
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // Escape closes the window, as people expect.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, busy])

  // ===== 1. Check in from the booking =======================================
  async function checkIn() {
    for (const m of MEALS.filter((x) => open.some((o) => o.key === x.key))) {
      const wrong = mealProblem(m.label, meals[m.key] ?? { from: '', to: '' }, m.pastMidnight)
      if (wrong) return setProblem(wrong)
    }
    const typed = mealsToSend(venue, meals)
    setBusy(true)
    setProblem(null)
    const answer = await checkInBooking(db, booking.id, typed)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    nudgeTvs(db, venue.id)
    rememberMeals(venue.id, typed)
    props.onCheckedIn(answer.data)
  }

  // ===== 2. Cancel, after asking ============================================
  async function cancel() {
    setBusy(true)
    setProblem(null)
    const answer = await cancelBooking(db, booking.id)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    props.onCancelled()
  }

  const days = `${arrivingWords(booking.arrives_on, today)} to ${arrivingWords(booking.leaves_on, today)}`

  return (
    <div className={styles.backdrop} onClick={() => !busy && onClose()}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        {asking ? (
          <>
            <h2 id="booking-window-title" className={styles.panelTitle}>
              Cancel {booking.guest_name}’s booking?
            </h2>
            <p className={styles.lead}>
              {roomNumber} becomes free for {days.toLowerCase()}. The booking is kept on record as
              cancelled.
            </p>
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            <div className={styles.windowActions}>
              <button
                type="button"
                className={styles.link}
                disabled={busy}
                onClick={() => setAsking(false)}
              >
                Keep the booking
              </button>
              <button
                type="button"
                className={styles.primary}
                disabled={busy}
                onClick={() => void cancel()}
              >
                {busy ? 'Cancelling…' : 'Cancel the booking'}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 id="booking-window-title" className={styles.panelTitle}>
              {booking.guest_name}
            </h2>
            <p className={styles.lead}>
              Room {roomNumber}, {days}, {nightsWords(booking.arrives_on, booking.leaves_on)}.
              {booking.guest_phone ? ` ${booking.guest_phone}.` : ''}
            </p>
            {booking.arrives_on < today && due && (
              <p className={styles.quiet}>
                They were due {arrivingWords(booking.arrives_on, today)}.
              </p>
            )}
            {canDesk && due && open.length > 0 && (
              <MealTimes
                meals={open.map((m) => m.key)}
                times={meals}
                idPrefix="booking-"
                onChange={setMeals}
              />
            )}
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            <div className={styles.windowActions}>
              {canDesk && (
                <>
                  <button
                    type="button"
                    className={styles.link}
                    disabled={busy}
                    onClick={() => setAsking(true)}
                  >
                    Cancel booking
                  </button>
                  <button
                    type="button"
                    className={styles.link}
                    disabled={busy}
                    onClick={props.onChange}
                  >
                    Change
                  </button>
                </>
              )}
              {canDesk && due ? (
                <button
                  type="button"
                  className={styles.primary}
                  disabled={busy}
                  onClick={() => void checkIn()}
                >
                  {busy ? 'Checking in…' : 'Check in'}
                </button>
              ) : (
                <button type="button" className={styles.primary} onClick={onClose}>
                  Close
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
