// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/bookings/money.ts: the money on a booking, and every action that
 * takes or gives it back (BOOKINGS-AND-BILLS.md sections 2 to 4,
 * 20261216170000_booking_money.sql).
 *
 * Why: one place for the booking's state (unpaid, part paid, paid,
 * expired), taking a payment on a booking, checking in with a payment,
 * passing an unpaid booked room to a walk-in, and releasing a booking with
 * a refund. Each returns the data, or a sentence in plain words.
 *
 * Never: write to payments, refunds or bookings directly. The database
 * functions lock the booking, refuse a double tap for 3 minutes, check the
 * PIN and keep the log.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinDoor } from '@/lib/auth/pin-door'
import type { CheckedIn } from '@/lib/stays/data'
import type { Method } from '@/lib/stays/payments'
import type { MealTimes } from '@/lib/venues/meals'

// ===== 1. Shapes =============================================================
export type BookingState = {
  booking_id: string
  // The room type's price for every night, in kobo; null with no price set.
  price_minor: number | null
  paid_minor: number
  refunded_minor: number
  // What holds the room under the hotel's rule.
  needs_minor: number
  // Paid enough to keep the room: nobody else may have it.
  held: boolean
  // The last night has gone and they never came.
  expired: boolean
}

// The hotel's rule for money at booking (section 2).
export type BookingRule = 'full' | 'part' | 'none'

export const RULES: { key: BookingRule; label: string; line: string }[] = [
  { key: 'full', label: 'Paid in full', line: 'The whole stay is paid before the room is kept.' },
  { key: 'part', label: 'Part payment', line: 'Any amount paid keeps the room.' },
  { key: 'none', label: 'No payment', line: 'A booking keeps the room until the guest comes.' },
]

export type ReleaseReason = 'changed_mind' | 'expired'

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m === 'just_recorded')
    return 'That payment was recorded a moment ago. If it really is a second one, wait 3 minutes.'
  if (m === 'needs_payment') return 'Please take a payment to check the guest in.'
  if (m === 'booking_paid') return 'That booking is paid, so the room stays with that guest.'
  if (m === 'booking_not_today') return 'That booking does not hold the room tonight.'
  if (m === 'not_expired') return 'That booking has not expired yet.'
  if (m === 'bad_refund') return 'The refund cannot be more than was paid.'
  if (m === 'bad_amount') return 'Please type the amount as a number, such as 45000.'
  if (m === 'bad_method') return 'Please pick how it was paid.'
  if (m === 'bad_reason') return 'Please pick why the room is let go.'
  if (m === 'bad_rule') return 'Please pick one of the three.'
  if (m === 'room_occupied') return 'That room already has a guest. Check them out first.'
  if (m === 'room_booked') return 'That room is booked for tonight. Please pick another room.'
  if (m === 'just_checked_in') return 'That guest was checked in a moment ago.'
  if (m === 'booking_not_open' || m === 'booking_not_here')
    return 'That booking has changed. Look at the list again.'
  if (m.includes('needs a name')) return 'Please give the guest’s name.'
  if (m.includes('phone number')) return 'That phone number does not look right.'
  if (m.includes('meal times')) return 'Please check the meal times, then try again.'
  if (m.toLowerCase().includes('fetch') || m.toLowerCase().includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '42501') return 'Only front desk or someone with admin access can do this.'
  return 'That did not save. Please try again.'
}

// ===== 2. What a booking's money says, in words ==============================
// What is paid now, after any refund.
export const paidNow = (s: BookingState) => s.paid_minor - s.refunded_minor

// The word on the booking: Expired (paid, never came), Paid, Part paid or
// Booked, unpaid.
export function moneyWord(s: BookingState | undefined): string {
  if (!s) return 'Booked'
  const paid = paidNow(s)
  if (s.expired) return 'Expired'
  if (paid <= 0) return 'Booked, unpaid'
  if (s.price_minor !== null && paid >= s.price_minor) return 'Paid'
  return 'Part paid'
}

// What is still to pay on the booking, or null when there is no price.
export function stillToPay(s: BookingState | undefined): number | null {
  if (!s || s.price_minor === null) return null
  return Math.max(0, s.price_minor - paidNow(s))
}

// ===== 3. Read ===============================================================
export async function bookingStates(
  db: SupabaseClient,
  venueId: string,
): Promise<Answer<Map<string, BookingState>>> {
  const { data, error } = await db.rpc('booking_states', { p_venue_id: venueId })
  if (error) return { data: null, problem: problem(error) }
  const rows = (data ?? []) as BookingState[]
  return {
    data: new Map(
      rows.map((r) => [
        r.booking_id,
        {
          ...r,
          price_minor: r.price_minor === null ? null : Number(r.price_minor),
          paid_minor: Number(r.paid_minor),
          refunded_minor: Number(r.refunded_minor),
          needs_minor: Number(r.needs_minor),
        },
      ]),
    ),
    problem: null,
  }
}

// ===== 4. Take money, check in ===============================================
export async function payBooking(
  db: SupabaseClient,
  bookingId: string,
  amountMinor: number,
  method: Method,
): Promise<Answer<string>> {
  const { data, error } = await db.rpc('booking_pay', {
    p_booking_id: bookingId,
    p_amount_minor: amountMinor,
    p_method: method,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: data as string, problem: null }
}

const checkedIn = (data: unknown): Answer<CheckedIn> => {
  const row = (Array.isArray(data) ? data[0] : data) as CheckedIn | undefined
  if (!row) return { data: null, problem: 'That did not save. Please try again.' }
  return { data: row, problem: null }
}

// A walk-in, with the payment taken at the desk (hotels).
export async function checkInPaid(
  db: SupabaseClient,
  venueId: string,
  roomId: string,
  name: string,
  phone: string,
  meals: MealTimes,
  amountMinor: number,
  method: Method,
): Promise<Answer<CheckedIn>> {
  const { data, error } = await db.rpc('check_in_paid', {
    p_venue_id: venueId,
    p_room_id: roomId,
    p_name: name,
    p_phone: phone.trim() === '' ? null : phone,
    p_meals: meals,
    p_amount_minor: amountMinor,
    p_method: method,
  })
  if (error) return { data: null, problem: problem(error) }
  return checkedIn(data)
}

// The booked guest arrives. amountMinor 0 when the booking is paid already.
export async function arriveBooking(
  db: SupabaseClient,
  bookingId: string,
  meals: MealTimes,
  amountMinor: number,
  method: Method | null,
): Promise<Answer<CheckedIn>> {
  const { data, error } = await db.rpc('booking_arrive', {
    p_booking_id: bookingId,
    p_meals: meals,
    p_amount_minor: amountMinor,
    p_method: method,
  })
  if (error) return { data: null, problem: problem(error) }
  return checkedIn(data)
}

// An unpaid booked room goes to a walk-in tonight; the booking is let go.
export async function transferBooking(
  db: SupabaseClient,
  bookingId: string,
  name: string,
  phone: string,
  meals: MealTimes,
  amountMinor: number,
  method: Method,
): Promise<Answer<CheckedIn>> {
  const { data, error } = await db.rpc('booking_transfer', {
    p_booking_id: bookingId,
    p_name: name,
    p_phone: phone.trim() === '' ? null : phone,
    p_meals: meals,
    p_amount_minor: amountMinor,
    p_method: method,
  })
  if (error) return { data: null, problem: problem(error) }
  return checkedIn(data)
}

// ===== 5. Let the room go, with any refund, with the PIN =====================
export async function releaseBooking(
  db: SupabaseClient,
  bookingId: string,
  reason: ReleaseReason,
  refundMinor: number,
  method: Method | null,
  pin: string,
): Promise<Answer<true>> {
  const door = await pinDoor(
    db,
    'booking_release',
    {
      p_booking_id: bookingId,
      p_reason: reason,
      p_refund_minor: refundMinor,
      p_method: method,
    },
    pin,
    problem,
  )
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}

// ===== 6. The hotel's rule (admin access) ====================================
export async function setBookingRule(
  db: SupabaseClient,
  venueId: string,
  rule: BookingRule,
): Promise<Answer<true>> {
  const { error } = await db.rpc('set_booking_rule', { p_venue_id: venueId, p_rule: rule })
  if (error)
    return {
      data: null,
      problem:
        error.code === '42501' ? 'Only someone with admin access can change this.' : problem(error),
    }
  return { data: true, problem: null }
}
