// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/stays/payments.ts: a stay's payments and its expected checkout.
 *
 * Why: the In house screen records money and changes checkouts; one place
 * for those queries, each returning the data or a sentence in plain words.
 *
 * Never: write to payments directly. record_payment is the only door: it
 * locks the stay, refuses a double tap within 3 minutes, and logs it.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinDoor } from '@/lib/auth/pin-door'
import { TOO_LATE } from '@/lib/venues/removed'

// ===== 1. Shapes =============================================================
export type Method = 'cash' | 'transfer' | 'pos' | 'card'
export type Purpose = 'room' | 'extra'

export type Payment = {
  id: string
  stay_id: string
  amount_minor: number
  method: Method
  purpose: Purpose
  note: string | null
  taken_at: string
  // The department it was for, or null for the bill (20261222120000).
  area?: 'kitchen' | 'bar' | null
}

export const METHODS: { key: Method; label: string }[] = [
  { key: 'cash', label: 'Cash' },
  { key: 'transfer', label: 'Transfer' },
  { key: 'pos', label: 'POS' },
  { key: 'card', label: 'Card' },
]

// What an extra was for, offered with one tap; Other types any.
export const USUAL_EXTRAS = ['Laundry', 'Food and drinks', 'Late checkout', 'Extra night']

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (error.code === '55000') return TOO_LATE
  if (m === 'just_recorded')
    return 'That payment was recorded a moment ago. If it really is a second one, wait 3 minutes.'
  if (m === 'checkout_day_out_of_range') return 'Please pick a day after they came, within a year.'
  if (m === 'room_booked')
    return 'The room is booked from an earlier day. Please pick a day before that booking.'
  if (m.includes('not open') || m.includes('not here')) return 'That guest has already checked out.'
  if (m.toLowerCase().includes('fetch') || m.toLowerCase().includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '23514') return 'Please check the amount and what it was for.'
  return 'That did not save. Please try again.'
}

// ===== 2. Read ===============================================================
const FIELDS = 'id, stay_id, amount_minor, method, purpose, note, taken_at, area'

// The payments for the stays given, oldest first.
export async function paymentsFor(
  db: SupabaseClient,
  stayIds: string[],
): Promise<Answer<Payment[]>> {
  if (stayIds.length === 0) return { data: [], problem: null }
  const { data, error } = await db
    .from('payments')
    .select(FIELDS)
    .in('stay_id', stayIds)
    .is('archived_at', null)
    .order('taken_at')
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as Payment[], problem: null }
}

// ===== 3. Write ==============================================================
export async function recordPayment(
  db: SupabaseClient,
  stayId: string,
  amountMinor: number,
  method: Method,
  purpose: Purpose,
  note: string | null,
): Promise<Answer<string>> {
  const { data, error } = await db.rpc('record_payment', {
    p_stay_id: stayId,
    p_amount_minor: amountMinor,
    p_method: method,
    p_purpose: purpose,
    p_note: note,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: data as string, problem: null }
}

export async function setCheckout(
  db: SupabaseClient,
  stayId: string,
  day: string | null,
): Promise<Answer<true>> {
  const { error } = await db.rpc('set_checkout', { p_stay_id: stayId, p_day: day })
  if (error) return { data: null, problem: problem(error) }
  return { data: true, problem: null }
}

// ===== 4. Removing a payment, and the Removed list ===========================
// Admin access only (the database checks it). The payment is kept, marked
// removed, and can be put back from the Removed list.
// With the person's PIN (20261216050000_pin_actions).
export async function removePayment(
  db: SupabaseClient,
  paymentId: string,
  pin: string,
): Promise<Answer<true>> {
  const door = await pinDoor(db, 'remove_payment', { p_payment_id: paymentId }, pin, (error) =>
    error.code === '42501'
      ? 'Only someone with admin access can remove a payment.'
      : problem(error),
  )
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}

export async function restorePayment(db: SupabaseClient, paymentId: string): Promise<Answer<true>> {
  const { error } = await db.rpc('restore_payment', { p_payment_id: paymentId })
  if (error)
    return {
      data: null,
      problem:
        error.code === '42501'
          ? 'Only someone with admin access can put a payment back.'
          : problem(error),
    }
  return { data: true, problem: null }
}

export type RemovedPayment = Payment & {
  archived_at: string
  guestName: string
  roomId: string | null
}

// Every removed payment at the venue, newest first, with whose stay it was.
export async function removedPayments(
  db: SupabaseClient,
  venueId: string,
): Promise<Answer<RemovedPayment[]>> {
  const { data, error } = await db
    .from('payments')
    .select(`${FIELDS}, archived_at`)
    .eq('venue_id', venueId)
    .not('archived_at', 'is', null)
    .order('archived_at', { ascending: false })
  if (error) return { data: null, problem: problem(error) }
  const rows = (data ?? []) as (Payment & { archived_at: string })[]
  const ids = [...new Set(rows.map((p) => p.stay_id))]
  if (ids.length === 0) return { data: [], problem: null }
  const stays = await db.from('stays').select('id, room_id, guest:guests(name)').in('id', ids)
  if (stays.error) return { data: null, problem: problem(stays.error) }
  const byId = new Map(
    (
      (stays.data ?? []) as unknown as { id: string; room_id: string; guest: { name: string } }[]
    ).map((s) => [s.id, s]),
  )
  return {
    data: rows.map((p) => ({
      ...p,
      guestName: byId.get(p.stay_id)?.guest.name ?? 'A guest',
      roomId: byId.get(p.stay_id)?.room_id ?? null,
    })),
    problem: null,
  }
}
