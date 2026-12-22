// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/orders/data.ts: a department's side of In house (20261222120000): the
 * guests it may order for, what it sold one of them, an order taken on the
 * phone, and a payment for what it sold.
 *
 * Why: Anthony, 2026-12-21 (REVIEW B6, B8, B9): the guest rings, the kitchen
 * finds them, picks from its own menu and submits; each department sees and
 * prints only its own sales.
 *
 * Never: send a price (the menu's is used, in the database); ask for the
 * guest's phone number or whole bill (the database never gives them here).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Job } from '@/lib/menu/departments'
import type { Area, Charge } from '@/lib/stays/charges'
import type { Method, Payment } from '@/lib/stays/payments'

// ===== 1. Shapes =============================================================
export type DepartmentGuest = {
  stay_id: string
  room: string
  guest: string
  sold_minor: number
  owed_minor: number
}

export type DepartmentBill = {
  room: string
  guest: string
  sold_minor: number
  paid_minor: number
  owed_minor: number
  // This person may take the money here; if not, the front desk collects.
  takes_payment: boolean
  charges: (Omit<Charge, 'stay_id'> & { area: Area })[]
  payments: Omit<Payment, 'stay_id'>[]
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m === 'just_ordered')
    return 'That order was sent a moment ago. If it really is a second one, wait 30 seconds.'
  if (m === 'just_recorded')
    return 'That payment was recorded a moment ago. If it really is a second one, wait 3 minutes.'
  if (m === 'sold_out') return 'Something on the order has just sold out. Please pick again.'
  if (m === 'bad_items') return 'The menu has changed. Please close this and pick again.'
  if (m === 'too_much') return 'That is more than is owed for it. Please check the amount.'
  if (m === 'bad_amount') return 'Please check the amount.'
  if (m === 'desk_collects') return 'The front desk takes this payment.'
  if (m.includes('not open')) return 'That guest has already checked out.'
  if (error.code === '42501') return 'This is for another job.'
  if (m.toLowerCase().includes('fetch') || m.toLowerCase().includes('network'))
    return 'No connection. Check the internet, then try again.'
  return 'That did not work. Please try again.'
}

// ===== 2. Read ===============================================================
export async function departmentGuests(
  db: SupabaseClient,
  venueId: string,
  job: Job,
  search: string,
): Promise<Answer<DepartmentGuest[]>> {
  const { data, error } = await db.rpc('department_guests', {
    p_venue_id: venueId,
    p_job: job,
    p_search: search,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as DepartmentGuest[], problem: null }
}

export async function departmentBill(
  db: SupabaseClient,
  stayId: string,
  job: Job,
): Promise<Answer<DepartmentBill>> {
  const { data, error } = await db.rpc('department_bill', { p_stay_id: stayId, p_job: job })
  if (error) return { data: null, problem: problem(error) }
  return { data: data as DepartmentBill, problem: null }
}

// ===== 3. Write ==============================================================
export async function phoneOrder(
  db: SupabaseClient,
  stayId: string,
  job: Job,
  items: { dish: string; qty: number }[],
): Promise<Answer<string>> {
  const { data, error } = await db.rpc('phone_order', {
    p_stay_id: stayId,
    p_job: job,
    p_items: items,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: String(data), problem: null }
}

export async function payDepartment(
  db: SupabaseClient,
  stayId: string,
  job: Job,
  amountMinor: number,
  method: Method,
): Promise<Answer<string>> {
  const { data, error } = await db.rpc('pay_department', {
    p_stay_id: stayId,
    p_job: job,
    p_amount_minor: amountMinor,
    p_method: method,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: String(data), problem: null }
}
