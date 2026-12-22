// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/stays/data.ts: checking guests in and out, and reading who is in
 * which room and who is on the Gold List.
 *
 * Why: one place for every query the Check-Ins and Gold List screens make,
 * so the screens only draw. Each function returns the data, or a sentence
 * in plain words for the screen to show.
 *
 * Never: write to guests or stays directly. The database functions
 * check_in and check_out do the locking, the visit count and the log.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinDoor } from '@/lib/auth/pin-door'
import type { MealTimes } from '@/lib/venues/meals'
import { keepAnswer } from '@/lib/early/kept'

// ===== 1. Shapes =============================================================
export type OpenStay = {
  id: string
  room_id: string
  visit_number: number
  checked_in_at: string
  // The day they are due out (YYYY-MM-DD), once somebody sets it.
  expected_checkout: string | null
  // The room type's price a night when they checked in, in kobo.
  night_price_minor: number | null
  // The coupon on this stay, if one was given (20261222090000_bill_discount).
  discount_kind: 'percent' | 'amount' | null
  discount_value: number | null
  discount_note: string | null
  guest: { name: string; phone: string | null; gold_since: string | null }
}

export type GoldGuest = {
  id: string
  name: string
  phone: string | null
  visit_count: number
  gold_since: string
  last_stay_at: string | null
}

export type CheckedIn = { stay_id: string; visit_number: number; gold: boolean }

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m === 'room_occupied') return 'That room already has a guest. Check them out first.'
  if (m === 'room_booked') return 'That room is booked for tonight. Please pick another room.'
  if (m === 'just_checked_in') return 'That guest was checked in a moment ago.'
  if (m.includes('needs a name')) return 'Please give the guest’s name.'
  if (m.includes('phone number')) return 'That phone number does not look right.'
  if (m.includes('meal times')) return 'Please check the meal times, then try again.'
  if (m.includes('not available')) return 'That room cannot take a guest right now.'
  if (m.includes('not open')) return 'That guest has already checked out.'
  if (m.toLowerCase().includes('fetch') || m.toLowerCase().includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '42501') return 'You do not work at this venue.'
  return 'That did not save. Please try again.'
}

// ===== 2. Who is in now ======================================================
export async function openStays(db: SupabaseClient, venueId: string): Promise<Answer<OpenStay[]>> {
  const { data, error } = await db
    .from('stays')
    .select(
      'id, room_id, visit_number, checked_in_at, expected_checkout, night_price_minor, discount_kind, discount_value, discount_note, guest:guests(name, phone, gold_since)',
    )
    .eq('venue_id', venueId)
    .is('checked_out_at', null)
  if (error) return { data: null, problem: problem(error) }
  return keepAnswer('stays', venueId, {
    data: (data ?? []) as unknown as OpenStay[],
    problem: null,
  })
}

// ===== 3. Check in and out ===================================================
export async function checkIn(
  db: SupabaseClient,
  venueId: string,
  roomId: string,
  name: string,
  phone: string,
  meals: MealTimes = {},
): Promise<Answer<CheckedIn>> {
  const { data, error } = await db.rpc('check_in', {
    p_venue_id: venueId,
    p_room_id: roomId,
    p_name: name,
    p_phone: phone.trim() === '' ? null : phone,
    p_meals: meals,
  })
  if (error) return { data: null, problem: problem(error) }
  const row = (Array.isArray(data) ? data[0] : data) as CheckedIn | undefined
  if (!row) return { data: null, problem: 'That did not save. Please try again.' }
  return { data: row, problem: null }
}

// With the person's PIN (20261216050000_pin_actions). problem may be
// PIN_LOCKED: five wrong PINs, sign in again.
export async function checkOut(
  db: SupabaseClient,
  stayId: string,
  pin: string,
): Promise<Answer<true>> {
  const door = await pinDoor(db, 'check_out', { p_stay_id: stayId }, pin, problem)
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}

// ===== 4. The Gold List ======================================================
export async function goldList(db: SupabaseClient, venueId: string): Promise<Answer<GoldGuest[]>> {
  const { data, error } = await db
    .from('guests')
    .select('id, name, phone, visit_count, gold_since, last_stay_at')
    .eq('venue_id', venueId)
    .not('gold_since', 'is', null)
    .order('visit_count', { ascending: false })
  if (error) return { data: null, problem: problem(error) }
  return keepAnswer('gold', venueId, { data: (data ?? []) as GoldGuest[], problem: null })
}
