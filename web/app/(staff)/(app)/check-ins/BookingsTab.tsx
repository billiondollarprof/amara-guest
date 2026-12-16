// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * BookingsTab.tsx: the Bookings tab of Check-Ins (BUILD B.2). Arriving
 * today first (with anyone due before who has not come), then the rest,
 * soonest first. New booking at the top. Tap a booking to check them in,
 * change it or cancel it.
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
import styles from '@/lib/ui/panels.module.css'
import own from './stays.module.css'
import { arrivingWords } from './BookingForm'
import { Cut } from '@/lib/ui/Cut'

type Props = {
  bookings: Booking[]
  roomNumber: (roomId: string) => string
  today: string
  canDesk: boolean
  onNew: () => void
  onOpen: (booking: Booking) => void
}

export function BookingsTab({ bookings, roomNumber, today, canDesk, onNew, onOpen }: Props) {
  const { due, later } = groupBookings(bookings, today)

  const row = (b: Booking, when: string) => (
    <li key={b.id}>
      <button type="button" className={own.bookingRow} onClick={() => onOpen(b)}>
        <Cut className={own.bookingRoom}>{roomNumber(b.room_id)}</Cut>
        <Cut className={own.bookingGuest}>{b.guest_name}</Cut>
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
    </section>
  )
}
