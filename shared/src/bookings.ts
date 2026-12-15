// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * bookings.ts: the days of a booking, in words staff read, and how the
 * Bookings list is grouped (BUILD B.2).
 *
 * The rules (20261215130000_bookings.sql): a booking holds the nights from
 * the day the guest arrives up to the day they leave. It may be checked in
 * on any day it holds; once its leaving day comes it is over.
 *
 * Days are YYYY-MM-DD in the venue's own time zone (dayIn in bill.ts).
 *
 * Never: work out a day from the device's own clock alone; pass the
 * venue's today in.
 */
import { daysBetween } from './bill'

// ===== 1. Days ===============================================================
// The day n days after the one given.
export function addDays(day: string, n: number): string {
  const moment = new Date(`${day}T00:00:00Z`)
  moment.setUTCDate(moment.getUTCDate() + n)
  return moment.toISOString().slice(0, 10)
}

// "Today", "Tomorrow", "Yesterday", else "Wed 17 Dec".
export function dayWords(day: string, today: string): string {
  const gap = daysBetween(today, day)
  if (gap === 0) return 'Today'
  if (gap === 1) return 'Tomorrow'
  if (gap === -1) return 'Yesterday'
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    timeZone: 'UTC',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
}

export function nightsWords(arrives: string, leaves: string): string {
  const n = Math.max(1, daysBetween(arrives, leaves))
  return n === 1 ? '1 night' : `${n} nights`
}

// ===== 2. The list ===========================================================
export type BookingDays = { id: string; room_id: string; arrives_on: string; leaves_on: string }

// Due: may be checked in today (arrived today, or due before and not yet
// come). Later: arriving after today, soonest first. Over: dropped.
export function groupBookings<T extends BookingDays>(
  bookings: T[],
  today: string,
): { due: T[]; later: T[] } {
  const live = bookings.filter((b) => b.leaves_on > today)
  const byArrival = (a: T, b: T) =>
    a.arrives_on < b.arrives_on ? -1 : a.arrives_on > b.arrives_on ? 1 : 0
  return {
    due: live.filter((b) => b.arrives_on <= today).sort(byArrival),
    later: live.filter((b) => b.arrives_on > today).sort(byArrival),
  }
}

// The booking that holds this room tonight, if any.
export function bookedTonight<T extends BookingDays>(
  bookings: T[],
  roomId: string,
  today: string,
): T | null {
  return (
    bookings.find((b) => b.room_id === roomId && b.arrives_on <= today && b.leaves_on > today) ??
    null
  )
}
