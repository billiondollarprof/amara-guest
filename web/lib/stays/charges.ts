// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/stays/charges.ts: what a guest takes, on their bill (food, a drink,
 * laundry, anything with a price), and letting a guest leave owing.
 *
 * Why: Anthony, 2026-12-16 (HOTEL-OPS.md item 2): whatever a guest takes is
 * recorded against them, check out waits until it is paid, and only admin
 * access lets a guest leave owing (20261216070000_guest_bill).
 *
 * Never: write to stay_charges directly. add_charge is the only way on: it
 * locks the stay, refuses a double tap within 30 seconds, and logs it.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinDoor } from '@/lib/auth/pin-door'
import { TOO_LATE } from '@/lib/venues/removed'

// ===== 1. Shapes =============================================================
export type Area = 'kitchen' | 'bar' | 'laundry' | 'other'

export type Charge = {
  id: string
  stay_id: string
  what: string
  area: Area
  amount_minor: number
  added_at: string
}

export const AREAS: { key: Area; label: string }[] = [
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'bar', label: 'Bar' },
  { key: 'laundry', label: 'Laundry' },
  { key: 'other', label: 'Services' },
]

// What each area usually puts on a bill, one tap each; Other types any.
export const USUAL: Record<Area, string[]> = {
  kitchen: ['Breakfast', 'Lunch', 'Dinner', 'Room service'],
  bar: ['Drinks', 'Wine', 'Minibar'],
  laundry: ['Laundry', 'Pressing', 'Dry cleaning'],
  other: ['Late checkout', 'Airport pickup', 'Spa'],
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (error.code === '55000') return TOO_LATE
  if (m === 'just_added')
    return 'That went on the bill a moment ago. If it really is a second one, wait 30 seconds.'
  if (m === 'bad_what') return 'Please say what it was, in 60 letters or fewer.'
  if (m === 'bad_amount' || error.code === '23514') return 'Please check the amount.'
  if (m.includes('not open')) return 'That guest has already checked out.'
  if (m.toLowerCase().includes('fetch') || m.toLowerCase().includes('network'))
    return 'No connection. Check the internet, then try again.'
  return 'That did not save. Please try again.'
}

// ===== 2. Read ===============================================================
const FIELDS = 'id, stay_id, what, area, amount_minor, added_at'

// What is on the bills of the stays given, oldest first.
export async function chargesFor(db: SupabaseClient, stayIds: string[]): Promise<Answer<Charge[]>> {
  if (stayIds.length === 0) return { data: [], problem: null }
  const { data, error } = await db
    .from('stay_charges')
    .select(FIELDS)
    .in('stay_id', stayIds)
    .is('archived_at', null)
    .order('added_at')
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as Charge[], problem: null }
}

export type RemovedCharge = Charge & { archived_at: string }

// Every charge taken off a bill at the venue, newest first.
export async function removedCharges(
  db: SupabaseClient,
  venueId: string,
): Promise<Answer<RemovedCharge[]>> {
  const { data, error } = await db
    .from('stay_charges')
    .select(`${FIELDS}, archived_at`)
    .eq('venue_id', venueId)
    .not('archived_at', 'is', null)
    .order('archived_at', { ascending: false })
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as RemovedCharge[], problem: null }
}

// ===== 3. Write ==============================================================
export type NewCharge = { what: string; area: Area; amountMinor: number }

// Everything on the list at once: all of it goes on the bill, or none.
export async function addCharges(
  db: SupabaseClient,
  stayId: string,
  items: NewCharge[],
): Promise<Answer<true>> {
  const { error } = await db.rpc('add_charges', {
    p_stay_id: stayId,
    p_items: items.map((c) => ({ what: c.what, area: c.area, amount_minor: c.amountMinor })),
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: true, problem: null }
}

// Admin access and the PIN. The charge is kept, marked removed, and can be
// put back from the Removed list within 30 days.
export async function removeCharge(
  db: SupabaseClient,
  chargeId: string,
  pin: string,
): Promise<Answer<true>> {
  const door = await pinDoor(db, 'remove_charge', { p_charge_id: chargeId }, pin, (error) =>
    error.code === '42501'
      ? 'Only someone with admin access can take something off a bill.'
      : problem(error),
  )
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}

export async function restoreCharge(db: SupabaseClient, chargeId: string): Promise<Answer<true>> {
  const { error } = await db.rpc('restore_charge', { p_charge_id: chargeId })
  if (error)
    return {
      data: null,
      problem:
        error.code === '42501' ? 'Only someone with admin access can put it back.' : problem(error),
    }
  return { data: true, problem: null }
}

// ===== 4. Leaving owing ======================================================
// Admin access and the PIN. Logged as left_owing; the balance stays on the
// stay's record.
export async function checkOutOwing(
  db: SupabaseClient,
  stayId: string,
  pin: string,
): Promise<Answer<true>> {
  const door = await pinDoor(db, 'check_out_owing', { p_stay_id: stayId }, pin, (error) =>
    error.code === '42501'
      ? 'Only someone with admin access can let a guest leave owing.'
      : problem(error),
  )
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}
