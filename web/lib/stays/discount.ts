// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/stays/discount.ts: a coupon on a guest's bill, given or taken off.
 *
 * Why: Anthony, 2026-12-22: a place for a discount in case the hotel offers a
 * coupon. Money, so the PIN, as every action that moves a bill
 * (20261222090000_bill_discount.sql). Front desk or admin access.
 *
 * Never: work the discount out here (shared/src/bill.ts does, and the
 * database does the same sum); keep or log the PIN.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinDoor } from '@/lib/auth/pin-door'

type Answer = { data: true; problem: null } | { data: null; problem: string }

function words(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m.includes('bad_discount')) return 'Please check the coupon name and the amount.'
  if (m.includes('not open')) return 'That guest has already checked out.'
  if (error.code === '42501') return 'Only front desk or admin access can give a discount.'
  if (m.toLowerCase().includes('fetch') || m.toLowerCase().includes('network'))
    return 'No connection. Check the internet, then try again.'
  return 'That did not save. Please try again.'
}

export async function setDiscount(
  db: SupabaseClient,
  stayId: string,
  kind: 'percent' | 'amount',
  value: number,
  note: string,
  pin: string,
): Promise<Answer> {
  const door = await pinDoor(
    db,
    'set_discount',
    { p_stay_id: stayId, p_kind: kind, p_value: value, p_note: note },
    pin,
    words,
  )
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}

export async function clearDiscount(
  db: SupabaseClient,
  stayId: string,
  pin: string,
): Promise<Answer> {
  const door = await pinDoor(db, 'clear_discount', { p_stay_id: stayId }, pin, words)
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}
