// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * BookingsTab.tsx: the Bookings tab of Check-Ins (BUILD B.2). Arriving
 * today first (with anyone due before who has not come), then the rest,
 * soonest first, then Expired: paid bookings whose nights passed and who
 * never came, until the room is released. Each row says its money: Booked,
 * unpaid; Part paid; Paid; Expired (BOOKINGS-AND-BILLS.md section 3).
 * New booking at the top. Tap a booking to check them in, take a payment,
 * give the room to a walk-in, release it, change it or cancel it.
 *
 * Why: Anthony, 2026-12-15: "Bookings sit inside Check-Ins, kept
 * uncluttered": today's arrivals, then the rest.
 *
 * Never: show a booking that is over, or cancelled (listBookings does not
 * load them); let someone who only looks make a booking.
 */
'use client'

import { groupBookings, nightsWords } from '@amara/shared'
import type { Booking } from '@/lib/bookings/data'
import { moneyWord, type BookingState } from '@/lib/bookings/money'
import styles from '@/lib/ui/panels.module.css'
import own from './stays.module.css'
import { arrivingWords } from './BookingForm'
import { Cut } from '@/lib/ui/Cut'

type Props = {
  bookings: Booking[]
  // Each booking's money, by its id (hotels).
  states: Map<string, BookingState>
  showMoney: boolean
  roomNumber: (roomId: string) => string
  today: string
  canDesk: boolean
  onNew: () => void
  onOpen: (booking: Booking) => void
}

export function BookingsTab(props: Props) {
  const { bookings, states, showMoney, roomNumber, today, canDesk, onNew, onOpen } = props
  // Expired ones are listed on their own; the rest by when they come.
  const expired = bookings.filter((b) => b.leaves_on <= today)
  const { due, later } = groupBookings(
    bookings.filter((b) => b.leaves_on > today),
    today,
  )
  const money = (b: Booking) => {
    if (!showMoney) return null
    const word = moneyWord(states.get(b.id))
    const late = word === 'Booked, unpaid' || word === 'Expired'
    return <span className={`${own.rowMoney} ${late ? own.rowMoneyDue : ''}`}>{word}</span>
  }

  const row = (b: Booking, when: string) => (
    <li key={b.id}>
      <button type="button" className={own.bookingRow} onClick={() => onOpen(b)}>
        <Cut className={own.bookingRoom}>{roomNumber(b.room_id)}</Cut>
        <Cut className={own.bookingGuest}>{b.guest_name}</Cut>
        {money(b)}
        <span className={own.bookingWhen}>
          {when}, {nightsWords(b.arrives_on, b.leaves_on)}
        </span>
      </button>
    </li>
  )

  return (
    <section className={styles.panel} aria-label="Bookings">
      <div className={own.bookingHead}>
        <h2 className={styles.panelTitle}>Arriving today</h2>
        {canDesk && (
          <button type="button" className={styles.primary} onClick={onNew}>
            New booking
          </button>
        )}
      </div>
      {due.length === 0 ? (
        <p className={styles.quiet}>Nobody is booked to arrive today.</p>
      ) : (
        <ul className={own.bookingList}>
          {due.map((b) =>
            row(
              b,
              b.arrives_on < today
                ? `Due ${arrivingWords(b.arrives_on, today)}`
                : canDesk
                  ? 'Tap to check in'
                  : 'Today',
            ),
          )}
        </ul>
      )}
      <h3 className={styles.subTitle}>Coming up</h3>
      {later.length === 0 ? (
        <p className={styles.quiet}>No other bookings yet.</p>
      ) : (
        <ul className={own.bookingList}>
          {later.map((b) => row(b, `Arriving ${arrivingWords(b.arrives_on, today)}`))}
        </ul>
      )}
      {expired.length > 0 && (
        <>
          <h3 className={styles.subTitle}>Expired</h3>
          <p className={styles.quiet}>
            Paid, but their nights have passed. Release the room, with any refund.
          </p>
          <ul className={own.bookingList}>
            {expired.map((b) => row(b, `Was due ${arrivingWords(b.arrives_on, today)}`))}
          </ul>
        </>
      )}
    </section>
  )
}
