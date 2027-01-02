// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/hooks.ts: the hotel's booking system key, and the messages it
 * has sent (BUILD B.3).
 *
 * Why: Details shows whether a key is working, makes a new one (shown
 * once), stops it, and lists the last messages. The database decides who
 * may (admin access) and keeps only the key's fingerprint.
 *
 * Never: ask for key_hash (the database will not give it); keep a new key
 * anywhere but the screen that showed it.
 */
import { APP, appAddress } from '@amara/shared'
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinDoor } from '@/lib/auth/pin-door'

export type HookKey = {
  id: string
  key_hint: string
  created_at: string
  last_used_at: string | null
}
export type HookEvent = {
  id: string
  event: string
  external_ref: string | null
  result: string
  at: string
}
export type HookState = { key: HookKey | null; events: HookEvent[] }

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

// 1. The address a booking system sends to. On our own stellaxafe.com address
// Cloudflare's robot protection turns other companies' computers away (seen
// with GitHub's, 2026-12-29), so they are given the workers.dev one.
const FOR_MACHINES: Record<string, string> = {
  [APP]: 'https://amara-guest.billiondollarprof.workers.dev',
  'https://amaraguest-testing.stellaxafe.com':
    'https://amara-guest-testing.billiondollarprof.workers.dev',
}
export function hookAddress(origin = typeof location === 'undefined' ? '' : location.origin) {
  return `${FOR_MACHINES[appAddress(origin)] ?? origin}/api/hooks/bookings`
}

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (noConnection(m)) return NO_CONNECTION
  if (error.code === '42501') return 'Only someone with admin access can do this.'
  if (m.includes('too_many_keys')) return 'That is a lot of new keys. Please wait an hour.'
  if (m.includes('hotels_only')) return 'A booking system is for hotels.'
  if (m.includes('no_key')) return 'There is no key working now.'
  return 'That did not work. Please try again.'
}

// 2. The working key (if any) and the last 10 messages.
export async function hookState(db: SupabaseClient, venueId: string): Promise<Answer<HookState>> {
  const [keys, events] = await Promise.all([
    db
      .from('venue_hook_keys')
      .select('id, key_hint, created_at, last_used_at')
      .eq('venue_id', venueId)
      .is('stopped_at', null)
      .limit(1),
    db
      .from('hook_events')
      .select('id, event, external_ref, result, at')
      .eq('venue_id', venueId)
      .order('at', { ascending: false })
      .limit(10),
  ])
  const error = keys.error ?? events.error
  if (error) return { data: null, problem: problem(error) }
  return {
    data: {
      key: ((keys.data ?? [])[0] as HookKey | undefined) ?? null,
      events: (events.data ?? []) as HookEvent[],
    },
    problem: null,
  }
}

// 3. A new key, shown once. Any old key stops working at the same moment.
// Both with the person's PIN (20261216050000_pin_actions).
export async function makeHookKey(
  db: SupabaseClient,
  venueId: string,
  pin: string,
): Promise<Answer<string>> {
  const door = await pinDoor(db, 'hook_key_new', { p_venue_id: venueId }, pin, problem)
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: door.value, problem: null }
}

export async function stopHookKey(
  db: SupabaseClient,
  venueId: string,
  pin: string,
): Promise<Answer<true>> {
  const door = await pinDoor(db, 'hook_key_stop', { p_venue_id: venueId }, pin, problem)
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
}

// 4. A message's line in the list, in plain words. Never a name or phone.
const EVENT_WORDS: Record<string, string> = {
  booking: 'Booking',
  cancel: 'Cancelled',
  check_in: 'Check in',
  check_out: 'Check out',
  unknown: 'Message',
}
const RESULT_WORDS: Record<string, string> = {
  ok: 'done',
  same: 'no change',
  already: 'already done',
  unknown_room: 'no such room here',
  unknown_room_type: 'no such room type here',
  no_room_free: 'no room of that type free',
  room_type_mismatch: 'the room is not of that type',
  bad_paid: 'the amount paid was not understood',
  unknown_booking: 'no such booking here',
  room_booked: 'the room is booked then',
  room_occupied: 'someone is in the room',
  closed: 'the stay is closed',
  not_today: 'not today',
  bad_event: 'not understood',
  bad_id: 'no booking number',
  bad_name: 'no guest name',
  bad_phone: 'phone not understood',
  bad_days: 'dates not understood',
  bad_room: 'no room given',
  busy: 'too many at once',
  refused: 'refused',
}
export function eventLine(e: HookEvent): string {
  const what = EVENT_WORDS[e.event] ?? 'Message'
  const ref = e.external_ref ? ` ${e.external_ref}` : ''
  return `${what}${ref}: ${RESULT_WORDS[e.result] ?? e.result}`
}
export const eventDone = (e: HookEvent) => ['ok', 'same', 'already'].includes(e.result)
