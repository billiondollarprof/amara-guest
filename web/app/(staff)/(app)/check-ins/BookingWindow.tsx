// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * BookingWindow.tsx: the floating window for one booking (BUILD B.2,
 * BOOKINGS-AND-BILLS.md sections 1 to 4). It shows who, which room, which
 * nights and the money: Booked, unpaid; Part paid; Paid; or Expired.
 *
 * From here, by front desk or admin access:
 *   Check in      on a night the booking holds. Takes money now, unless
 *                 the booking was paid already; the booking's money moves
 *                 to the guest's bill.
 *   Take payment  money on the booking before they come.
 *   Give to a walk-in  an unpaid booking's room, tonight (TransferForm).
 *   Release the room   changed mind or expired, with any refund and the
 *                 PIN (ReleaseForm). A booking with money on it is let go
 *                 here, never by Cancel.
 *   Change, Cancel booking (with the PIN, when nothing was paid).
 *
 * Why: Anthony, 2026-12-15 and 2026-12-16. Asking first happens in a
 * floating window (Rhema's rule, 2026-12-02).
 *
 * Never: check in twice for a double tap (the button waits, and the
 * database refuses a booking already checked in); show Check in on a day
 * the booking does not hold; offer Give to a walk-in for a paid booking.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice, nightsWords } from '@amara/shared'
import { cancelBooking, checkInBooking, type Booking } from '@/lib/bookings/data'
import {
  arriveBooking,
  moneyWord,
  paidNow,
  stillToPay,
  type BookingState,
} from '@/lib/bookings/money'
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
import { BookingPayForm } from './BookingPayForm'
import { PayFields, readPay, type Pay } from './PayFields'
import { ReleaseForm } from './ReleaseForm'
import { TransferForm } from './TransferForm'
import { PinWindow } from '@/lib/ui/PinWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './stays.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  booking: Booking
  // Its money (booking_states); undefined while loading.
  state: BookingState | undefined
  roomNumber: string
  today: string
  canDesk: boolean
  onCheckedIn: (done: CheckedIn) => void
  // A walk-in took the room in place of the booked guest.
  onTransferred: (name: string, phone: string | null, done: CheckedIn) => void
  // A payment was taken, or the room released: the line to show.
  onMoney: (line: string, released: boolean) => void
  onChange: () => void
  onCancelled: () => void
  onClose: () => void
}

type Mode = 'view' | 'pay' | 'transfer' | 'release'

export function BookingWindow(props: Props) {
  const { db, venue, booking, state, roomNumber, today, canDesk, onClose } = props
  const due = booking.arrives_on <= today && booking.leaves_on > today
  const hotel = venue.kind === 'hotel'
  const paid = state ? paidNow(state) : 0
  const owing = stillToPay(state)
  const expired = state?.expired ?? false
  const open = openMeals(venue)
  const [mode, setMode] = useState<Mode>('view')
  const [meals, setMeals] = useState(() => rememberedMeals(venue.id))
  const [pay, setPay] = useState<Pay>({ amount: '', method: null })
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // Escape goes back a step, then closes, as people expect.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || busy || asking) return
      if (mode !== 'view') setMode('view')
      else onClose()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, busy, mode, asking])

  // ===== 1. Check in from the booking, with the money =======================
  async function checkIn() {
    for (const m of MEALS.filter((x) => open.some((o) => o.key === x.key))) {
      const wrong = mealProblem(m.label, meals[m.key] ?? { from: '', to: '' }, m.pastMidnight)
      if (wrong) return setProblem(wrong)
    }
    // Paid already: nothing more is needed now. Nothing paid: money now.
    const money = hotel ? readPay(pay, paid > 0) : { minor: 0, method: null }
    if (typeof money === 'string') return setProblem(money)
    const typed = mealsToSend(venue, meals)
    setBusy(true)
    setProblem(null)
    // A restaurant seats the guest from the booking; no money at the door.
    const answer = hotel
      ? await arriveBooking(db, booking.id, typed, money.minor, money.method)
      : await checkInBooking(db, booking.id, typed)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    nudgeTvs(db, venue.id)
    rememberMeals(venue.id, typed)
    props.onCheckedIn(answer.data)
  }

  const days = `${arrivingWords(booking.arrives_on, today)} to ${arrivingWords(booking.leaves_on, today)}`
  const word = moneyWord(state)
  // Amounts never break across lines (Anthony, 2026-12-16).
  const amount = (minor: number) => (
    <span className={styles.nowrap}>{formatPrice(minor, venue.currency)}</span>
  )
  const moneyLine =
    state === undefined ? null : (
      <>
        <strong className={own.moneyWord}>{word}.</strong>
        {state.price_minor !== null ? (
          <>
            {' '}
            {amount(paid)} paid of {amount(state.price_minor)}.
          </>
        ) : paid > 0 ? (
          <> {amount(paid)} paid.</>
        ) : null}
      </>
    )

  // ===== 2. The steps that open inside the window ===========================
  const back = () => {
    setMode('view')
    setProblem(null)
  }
  const step =
    mode === 'pay' ? (
      <BookingPayForm
        db={db}
        booking={booking}
        currency={venue.currency}
        owing={owing}
        onDone={(line) => props.onMoney(line, false)}
        onCancel={back}
      />
    ) : mode === 'transfer' ? (
      <TransferForm
        db={db}
        venue={venue}
        booking={booking}
        roomNumber={roomNumber}
        onDone={props.onTransferred}
        onCancel={back}
      />
    ) : mode === 'release' ? (
      <ReleaseForm
        db={db}
        booking={booking}
        roomNumber={roomNumber}
        currency={venue.currency}
        paid={paid}
        expired={expired}
        onDone={(line) => props.onMoney(line, true)}
        onCancel={back}
      />
    ) : null

  return (
    <div className={styles.backdrop} onClick={() => !busy && onClose()}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="booking-window-title" className={styles.panelTitle}>
          {booking.guest_name}
        </h2>
        <p className={styles.lead}>
          Room {roomNumber}, {days}, {nightsWords(booking.arrives_on, booking.leaves_on)}.
          {booking.guest_phone ? (
            <>
              {' '}
              <span className={styles.nowrap}>{booking.guest_phone}</span>.
            </>
          ) : null}
        </p>
        {hotel && moneyLine && <p className={own.moneyLine}>{moneyLine}</p>}
        {expired && <p className={styles.quiet}>Their nights have passed and they did not come.</p>}
        {step ?? (
          <>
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
            {canDesk && due && hotel && (
              <PayFields
                idPrefix="arrive-"
                currency={venue.currency}
                pay={pay}
                amountLabel={paid > 0 ? 'Paid now, if any' : 'Paid now'}
                owing={owing}
                onChange={(p) => {
                  setProblem(null)
                  setPay(p)
                }}
              />
            )}
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            {canDesk && hotel && (
              <div className={own.moreActions}>
                {!expired && (
                  <button
                    type="button"
                    className={styles.link}
                    disabled={busy}
                    onClick={() => setMode('pay')}
                  >
                    Take payment
                  </button>
                )}
                {due && paid <= 0 && state !== undefined && (
                  <button
                    type="button"
                    className={styles.link}
                    disabled={busy}
                    onClick={() => setMode('transfer')}
                  >
                    Give to a walk-in
                  </button>
                )}
                <button
                  type="button"
                  className={styles.link}
                  disabled={busy}
                  onClick={() => setMode('release')}
                >
                  Release the room
                </button>
              </div>
            )}
            <div className={styles.windowActions}>
              {canDesk && !expired && (
                <>
                  {paid <= 0 && (
                    <button
                      type="button"
                      className={styles.link}
                      disabled={busy}
                      onClick={() => setAsking(true)}
                    >
                      Cancel booking
                    </button>
                  )}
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
        {asking && (
          <PinWindow
            title={`Cancel ${booking.guest_name}’s booking?`}
            why={`${roomNumber} becomes free for ${days.toLowerCase()}. The booking is kept on record as cancelled.`}
            action="Cancel the booking"
            doing="Cancelling…"
            danger
            run={async (pin) => (await cancelBooking(db, booking.id, pin)).problem}
            onDone={() => {
              setAsking(false)
              props.onCancelled()
            }}
            onCancel={() => setAsking(false)}
          />
        )}
      </div>
    </div>
  )
}
