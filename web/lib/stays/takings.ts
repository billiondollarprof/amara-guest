// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/stays/takings.ts: the money taken, for History (OPEN 52, item 2b).
 *
 * Why: Anthony, 2026-12-16: "what each front desk collected this shift,
 * for the handover." The shape of Rhema's lib/history/history.ts.
 *
 * Never: work money out here. public.takings does the sums, and only for
 * the people allowed to see them (front desk: their own).
 */
import type { SupabaseClient } from '@supabase/supabase-js'

// ===== 1. Periods ============================================================
export type PeriodKey = 'shift' | 'today' | 'hours24' | 'week' | 'month' | 'custom'

export const PERIODS: { key: PeriodKey; label: string; adminOnly?: boolean }[] = [
  { key: 'shift', label: 'This shift' },
  { key: 'today', label: 'Today' },
  { key: 'hours24', label: 'Last 24 hours' },
  { key: 'week', label: 'This week', adminOnly: true },
  { key: 'month', label: 'This month', adminOnly: true },
  { key: 'custom', label: 'Choose dates', adminOnly: true },
]

// The start and end of a period on this device's clock. A week starts on
// Monday. "custom" takes the two datetime-local texts typed.
export function periodRange(
  key: PeriodKey,
  shiftStart: Date | null,
  from = '',
  to = '',
  now = new Date(),
): { from: Date; to: Date } | null {
  const midnight = new Date(now)
  midnight.setHours(0, 0, 0, 0)
  if (key === 'shift') return { from: shiftStart ?? midnight, to: now }
  if (key === 'today') return { from: midnight, to: now }
  if (key === 'hours24') return { from: new Date(now.getTime() - 24 * 3600 * 1000), to: now }
  if (key === 'week') {
    const monday = new Date(midnight)
    monday.setDate(midnight.getDate() - ((midnight.getDay() + 6) % 7))
    return { from: monday, to: now }
  }
  if (key === 'month') {
    const first = new Date(midnight)
    first.setDate(1)
    return { from: first, to: now }
  }
  const a = new Date(from)
  const b = new Date(to)
  if (!from || !to || Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b <= a) return null
  return { from: a, to: b }
}

// ===== 2. Shapes =============================================================
export type Bucket = { key: string; count: number; amount: number }
export type Takings = {
  total: number
  count: number
  by_method: Bucket[]
  by_purpose: Bucket[]
  payments: {
    id: string
    at: string
    room: string
    guest: string
    method: string
    purpose: string
    amount: number
    taken_by: string
  }[]
}
export type Taker = { user_id: string; full_name: string }

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }
const TROUBLE = 'The takings could not load. Check the connection and try again.'

// ===== 3. Ask the database ===================================================
// staff: admin's choice of one person; null is everybody (front desk always
// gets their own, whatever is sent).
export async function loadTakings(
  db: SupabaseClient,
  venueId: string,
  range: { from: Date; to: Date },
  staff: string | null,
): Promise<Answer<Takings>> {
  const { data, error } = await db.rpc('takings', {
    p_venue_id: venueId,
    p_from: range.from.toISOString(),
    p_to: range.to.toISOString(),
    p_staff: staff,
  })
  if (error || !data || typeof data !== 'object' || Array.isArray(data))
    return { data: null, problem: TROUBLE }
  return { data: data as Takings, problem: null }
}

// When this person last signed in with the email code: the start of the
// shift. Unlocking with the PIN does not change it.
export async function loadShiftStart(db: SupabaseClient): Promise<Date | null> {
  const { data, error } = await db.rpc('my_shift_start')
  if (error || typeof data !== 'string') return null
  const at = new Date(data)
  return Number.isNaN(at.getTime()) ? null : at
}

// The people who take payments, for admin's "Taken by".
export async function loadTakers(db: SupabaseClient, venueId: string): Promise<Taker[]> {
  const { data, error } = await db.rpc('takings_people', { p_venue_id: venueId })
  if (error || !Array.isArray(data)) return []
  return data as Taker[]
}
