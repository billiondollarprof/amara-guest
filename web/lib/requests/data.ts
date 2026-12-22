// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/requests/data.ts: what guests asked for from the Concierge on their
 * TV (BUILD 4.2), read by staff, and marked done.
 *
 * Why: the Requests screen and the alert in the frame only draw. The last
 * 200 are enough for a busy day at a big hotel; older ones stay in the
 * database.
 *
 * Never: write to concierge_requests directly (the database refuses;
 * concierge_done marks once, and logs it); read another venue's (RLS).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { OrderLine } from '@amara/shared'

export type GuestRequest = {
  id: string
  stay_id: string
  kind: string
  choice: string | null
  // Room service ordered from the TV's menu (HOTEL-OPS.md item 4).
  items?: OrderLine[] | null
  asked_at: string
  done_at: string | null
  // New, then In progress, then Ready; Served is done_at (20261221140000).
  stage?: 'new' | 'in_progress' | 'ready'
  // Dishes of the order the kitchen cannot supply.
  cant?: string[]
  room: { number: string; name: string | null } | null
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

const FIELDS =
  'id, stay_id, kind, choice, items, stage, cant, asked_at, done_at, room:rooms(number, name)'

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (m.includes('fetch') || m.includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '42501') return 'This request is for another job.'
  if (m.includes('stay_closed')) return 'The guest has checked out, so nothing can go on the bill.'
  if (m.includes('no_price')) return 'A dish picked has no price. Set it on the Menu first.'
  if (m.includes('already_done')) return 'This order is already served.'
  if (m.includes('bad_items')) return 'Please check the dishes and how many.'
  return 'That did not work. Please try again.'
}

export async function listRequests(
  db: SupabaseClient,
  venueId: string,
): Promise<Answer<GuestRequest[]>> {
  const { data, error } = await db
    .from('concierge_requests')
    .select(FIELDS)
    .eq('venue_id', venueId)
    .order('asked_at', { ascending: false })
    .limit(200)
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as unknown as GuestRequest[], problem: null }
}

// Every request still waiting, newest first: for the bell, the banner and
// Requests for you on Home (lib/requests/waiting.tsx).
export async function listWaiting(
  db: SupabaseClient,
  venueId: string,
): Promise<Answer<GuestRequest[]>> {
  const { data, error } = await db
    .from('concierge_requests')
    .select(FIELDS)
    .eq('venue_id', venueId)
    .is('done_at', null)
    .order('asked_at', { ascending: false })
    .limit(200)
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as unknown as GuestRequest[], problem: null }
}

// The newest waiting request, and how many are waiting: for the alert.
export async function newestWaiting(
  db: SupabaseClient,
  venueId: string,
): Promise<{ newest: GuestRequest | null; waiting: number } | null> {
  const { data, error, count } = await db
    .from('concierge_requests')
    .select(FIELDS, { count: 'exact' })
    .eq('venue_id', venueId)
    .is('done_at', null)
    .order('asked_at', { ascending: false })
    .limit(1)
  if (error) return null
  return { newest: ((data ?? [])[0] as unknown as GuestRequest) ?? null, waiting: count ?? 0 }
}

export async function markDone(db: SupabaseClient, requestId: string): Promise<Answer<string>> {
  const { data, error } = await db.rpc('concierge_done', { p_request_id: requestId })
  if (error) return { data: null, problem: problem(error) }
  return { data: String(data), problem: null }
}

// One stay's requests, newest first: for the guest's window in In house.
export async function listStayRequests(
  db: SupabaseClient,
  stayId: string,
): Promise<Answer<GuestRequest[]>> {
  const { data, error } = await db
    .from('concierge_requests')
    .select(FIELDS)
    .eq('stay_id', stayId)
    .order('asked_at', { ascending: false })
    .limit(50)
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as unknown as GuestRequest[], problem: null }
}

// Room service sent: the dishes and how many, each on the bill at the
// menu's price (20261216130000_request_jobs.sql). None: nothing to charge.
export async function serveRequest(
  db: SupabaseClient,
  requestId: string,
  items: { dish: string; qty: number }[],
): Promise<Answer<string>> {
  const { data, error } = await db.rpc('request_served', {
    p_request_id: requestId,
    p_items: items,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: String(data), problem: null }
}

// "Room 501", or the room's own name when it has one.
export function roomWords(room: GuestRequest['room']): string {
  if (!room) return 'A room'
  return room.name ? `${room.name} (${room.number})` : `Room ${room.number}`
}

// Move an order along: In progress, then Ready (20261221140000).
export async function stageRequest(
  db: SupabaseClient,
  requestId: string,
  stage: 'in_progress' | 'ready',
): Promise<Answer<string>> {
  const { data, error } = await db.rpc('request_stage', { p_request_id: requestId, p_stage: stage })
  if (error) return { data: null, problem: problem(error) }
  return { data: String(data), problem: null }
}

// Mark one dish "Not available", or clear it. Returns the dishes now marked.
export async function cantRequest(
  db: SupabaseClient,
  requestId: string,
  dish: string,
  cant: boolean,
): Promise<Answer<string[]>> {
  const { data, error } = await db.rpc('request_cant', {
    p_request_id: requestId,
    p_dish: dish,
    p_cant: cant,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as string[], problem: null }
}
