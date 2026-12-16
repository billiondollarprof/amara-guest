// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/bookings/data.ts: reading and making bookings (BUILD B.2), for the
 * Bookings tab of Check-Ins.
 *
 * Why: one place for every booking query, so the screens only draw. Each
 * function returns the data, or a sentence in plain words for the screen.
 *
 * Never: write to bookings directly. The database functions book,
 * booking_change, booking_cancel and booking_check_in lock the room, refuse
 * a night already taken and keep the log (20261215130000_bookings.sql).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinDoor } from '@/lib/auth/pin-door'
import type { CheckedIn } from '@/lib/stays/data'
import type { MealTimes } from '@/lib/venues/meals'

// ===== 1. Shapes =============================================================
export type Booking = {
  id: string
  room_id: string
  guest_name: string
  guest_phone: string | null
  // YYYY-MM-DD, the venue's days: the first night, and the morning they go.
  arrives_on: string
  leaves_on: string
  source: 'front_desk' | 'website' | 'webhook'
}

export type BookingAnswers = {
  roomId: string
  name: string
  phone: string
  arrives: string
  leaves: string
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m === 'room_booked') return 'That room is already booked for some of those nights.'
  if (m === 'room_occupied') return 'A guest is still in that room on some of those nights.'
  if (m === 'guest_name') return 'Please give the guest’s name.'
  if (m === 'guest_phone') return 'That phone number does not look right.'
  if (m === 'booking_days') return 'Please check the days: from today, for up to a year.'
  if (m === 'booking_not_today') return 'This booking starts on another day. Change it first.'
  if (m === 'booking_not_open' || m === 'booking_not_here')
    return 'That booking has changed. Look at the list again.'
  if (m === 'has_money')
    return 'Money was paid on this booking. Use Release the room, to decide the refund.'
  if (m === 'just_checked_in') return 'That guest was checked in a moment ago.'
  if (m.includes('not available')) return 'That room cannot be booked right now.'
  if (m.includes('meal times')) return 'Please check the meal times, then try again.'
  if (m.toLowerCase().includes('fetch') || m.toLowerCase().includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '42501') return 'Only front desk or someone with admin access can do this.'
  return 'That did not save. Please try again.'
}

// ===== 2. Read ===============================================================
// Every booking still to come or due, oldest arrival first.
export async function listBookings(
  db: SupabaseClient,
  venueId: string,
  today: string,
): Promise<Answer<Booking[]>> {
  const { data, error } = await db
    .from('bookings')
    .select('id, room_id, guest_name, guest_phone, arrives_on, leaves_on, source')
    .eq('venue_id', venueId)
    .eq('status', 'booked')
    .gt('leaves_on', today)
    .order('arrives_on')
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as Booking[], problem: null }
}

// Bookings by id, still booked: the expired ones with money on them, which
// stay listed until the room is released (BOOKINGS-AND-BILLS.md section 4).
export async function bookingsByIds(
  db: SupabaseClient,
  venueId: string,
  ids: string[],
): Promise<Answer<Booking[]>> {
  if (ids.length === 0) return { data: [], problem: null }
  const { data, error } = await db
    .from('bookings')
    .select('id, room_id, guest_name, guest_phone, arrives_on, leaves_on, source')
    .eq('venue_id', venueId)
    .eq('status', 'booked')
    .in('id', ids)
    .order('arrives_on')
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as Booking[], problem: null }
}

// The rooms that can be had for those nights.
export async function freeRooms(
  db: SupabaseClient,
  venueId: string,
  arrives: string,
  leaves: string,
): Promise<Answer<string[]>> {
  const { data, error } = await db.rpc('rooms_free', {
    p_venue_id: venueId,
    p_arrives: arrives,
    p_leaves: leaves,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: ((data ?? []) as { room_id: string }[]).map((r) => r.room_id), problem: null }
}

// ===== 3. Make, change, cancel ===============================================
const sent = (a: BookingAnswers) => ({
  p_room_id: a.roomId,
  p_name: a.name,
  p_phone: a.phone.trim() === '' ? null : a.phone,
  p_arrives: a.arrives,
  p_leaves: a.leaves,
})

export async function book(
  db: SupabaseClient,
  venueId: string,
  a: BookingAnswers,
): Promise<Answer<string>> {
  const { data, error } = await db.rpc('book', { p_venue_id: venueId, ...sent(a) })
  if (error) return { data: null, problem: problem(error) }
  return { data: data as string, problem: null }
}

export async function changeBooking(
  db: SupabaseClient,
  bookingId: string,
  a: BookingAnswers,
): Promise<Answer<true>> {
  const { error } = await db.rpc('booking_change', { p_booking_id: bookingId, ...sent(a) })
  if (error) return { data: null, problem: problem(error) }
  return { data: true, problem: null }
}

// With the person's PIN (20261216050000_pin_actions).
export async function cancelBooking(
  db: SupabaseClient,
  bookingId: string,
  pin: string,
): Promise<Answer<true>> {
  const door = await pinDoor(db, 'booking_cancel', { p_booking_id: bookingId }, pin, problem)
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}

// ===== 4. Check in from the booking ==========================================
export async function checkInBooking(
  db: SupabaseClient,
  bookingId: string,
  meals: MealTimes = {},
): Promise<Answer<CheckedIn>> {
  const { data, error } = await db.rpc('booking_check_in', {
    p_booking_id: bookingId,
    p_meals: meals,
  })
  if (error) return { data: null, problem: problem(error) }
  const row = (Array.isArray(data) ? data[0] : data) as CheckedIn | undefined
  if (!row) return { data: null, problem: 'That did not save. Please try again.' }
  return { data: row, problem: null }
}
