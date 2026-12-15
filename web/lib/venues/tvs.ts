// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/tvs.ts: which rooms have a TV, and pairing or freeing one.
 *
 * Why: the room window shows its TV; these are the only three calls it
 * needs. The database decides who may pair (admin access) and counts
 * wrong codes, so a screen cannot get round either.
 *
 * Never: read the TV table itself. Staff only ever see room, paired time
 * and last seen, through room_tvs.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { keepAnswer } from '@/lib/early/kept'

export type RoomTv = { room_id: string; paired_at: string; last_seen_at: string | null }

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (m.includes('fetch') || m.includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '42501')
    return 'Only the owner, a manager or a supervisor with admin access can change the TV.'
  if (m.includes('not available')) return 'This room cannot take a TV right now.'
  return 'That did not save. Please try again.'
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
