// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/tvs.ts: which rooms have a TV, and pairing or freeing one.
 *
 * Why: the TVs screen shows them; these are the only three calls it
 * need. The database decides who may pair (admin access) and counts
 * wrong codes, so a screen cannot get round either.
 *
 * Never: read the TV table itself. Staff only ever see room, paired time
 * and last seen, through room_tvs.
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import { keepAnswer } from '@/lib/early/kept'

export type RoomTv = { room_id: string; paired_at: string; last_seen_at: string | null }

// "a moment ago", "12 minutes ago", "3 hours ago", or the date.
export function ago(iso: string | null): string {
  if (!iso) return 'never'
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 2) return 'a moment ago'
  if (minutes < 60) return `${minutes} minutes ago`
  if (minutes < 90) return '1 hour ago'
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} hours ago`
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(iso))
}

// A TV asks at least every 5 minutes (tv/link.ts), so 10 without a word means
// it is off or has no internet.
// Judged against when the list was fetched, so a phone that loses its own
// internet never calls the hotel's TVs off.
export function isOn(tv: RoomTv, asOf: number): boolean {
  return !!tv.last_seen_at && asOf - new Date(tv.last_seen_at).getTime() < 10 * 60_000
}

// What to type on the TV, and what the TV's QR code opens on the phone.
export const tvAddress = () => `${location.host}/tv`
export const pairAddress = (code: string) => `${location.origin}/tvs/?code=${code}`

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (noConnection(m)) return NO_CONNECTION
  if (error.code === '42501') return 'Only someone with admin access can change the TV.'
  if (m.includes('not available')) return 'This room cannot take a TV right now.'
  return 'That did not work. Please try again.'
}

export async function roomTvs(db: SupabaseClient, venueId: string): Promise<Answer<RoomTv[]>> {
  const { data, error } = await db.rpc('room_tvs', { p_venue_id: venueId })
  if (error) return { data: null, problem: problem(error) }
  return keepAnswer('tvs', venueId, { data: (data ?? []) as RoomTv[], problem: null })
}

// The database answers 'ok', 'wrong_code' or 'too_many_tries'.
export async function pairTv(
  db: SupabaseClient,
  venueId: string,
  roomId: string,
  code: string,
): Promise<Answer<true>> {
  const { data, error } = await db.rpc('pair_tv', {
    p_venue_id: venueId,
    p_room_id: roomId,
    p_code: code,
  })
  if (error) return { data: null, problem: problem(error) }
  if (data === 'ok') return { data: true, problem: null }
  if (data === 'too_many_tries')
    return { data: null, problem: 'Too many wrong codes. Please wait 15 minutes, then try again.' }
  return {
    data: null,
    problem: 'That code is not right, or it has run out. Check the code on the TV now.',
  }
}

export async function unpairTv(db: SupabaseClient, roomId: string): Promise<Answer<true>> {
  const { error } = await db.rpc('unpair_tv', { p_room_id: roomId })
  if (error) return { data: null, problem: problem(error) }
  return { data: true, problem: null }
}
