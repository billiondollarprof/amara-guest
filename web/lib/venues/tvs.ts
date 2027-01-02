// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/tvs.ts: which rooms have a TV, and pairing or freeing one.
 *
 * Why: the TVs screen shows them. The database decides who may pair (the Pair
 * TVs tick) and who may unpair (admin access), and counts wrong codes, so a
 * screen cannot get round any of them.
 *
 * Never: read the TV table itself. Staff only ever see the room, the name,
 * paired time and last seen, through room_tvs.
 */
import { appAddress, TV, tvAddressFor } from '@amara/shared'
import { TVS_IN_AN_AREA, TVS_IN_A_ROOM } from '@amara/shared'
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import { keepAnswer } from '@/lib/early/kept'

export type RoomTv = {
  tv_id: string
  room_id: string
  // Which TV of the room: Bedroom, Sitting room. Null where nobody named it.
  name: string | null
  paired_at: string
  last_seen_at: string | null
}

// Every room's TVs, in the order they were paired.
export function tvsByRoom(tvs: RoomTv[]): Map<string, RoomTv[]> {
  const rooms = new Map<string, RoomTv[]>()
  for (const tv of tvs) rooms.set(tv.room_id, [...(rooms.get(tv.room_id) ?? []), tv])
  return rooms
}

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
// Typed by hand on a TV: our own TV address opens on the right page by itself.
export const tvAddress = () =>
  tvAddressFor(location.origin) === TV ? new URL(TV).host : `${location.host}/tv`
export const pairAddress = (code: string) => `${appAddress(location.origin)}/tvs/?code=${code}`

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (noConnection(m)) return NO_CONNECTION
  if (error.code === '42501') return 'You are not able to do that. Please ask an admin.'
  if (m.includes('tv_name')) return 'Please use a shorter name.'
  if (m.includes('not available')) return 'This room cannot take a TV right now.'
  return 'That did not work. Please try again.'
}

export async function roomTvs(db: SupabaseClient, venueId: string): Promise<Answer<RoomTv[]>> {
  const { data, error } = await db.rpc('room_tvs', { p_venue_id: venueId })
  if (error) return { data: null, problem: problem(error) }
  return keepAnswer('tvs', venueId, { data: (data ?? []) as RoomTv[], problem: null })
}

// How to pair: the TV's name, and the TV it takes the place of (null: one more).
export type HowToPair = { name: string | null; replaces: string | null }

const REFUSED: Record<string, string> = {
  too_many_tries: 'Too many wrong codes. Please wait 15 minutes, then try again.',
  tv_gone: 'That TV is no longer in the room. Please look again.',
  room_full: `A room can have ${TVS_IN_A_ROOM} TVs. This one takes the place of another.`,
}

export async function pairTv(
  db: SupabaseClient,
  venueId: string,
  roomId: string,
  code: string,
  how: HowToPair,
  area = false,
): Promise<Answer<true>> {
  const { data, error } = await db.rpc('tv_pair_room', {
    p_venue_id: venueId,
    p_room_id: roomId,
    p_code: code,
    p_name: how.name,
    p_replace: how.replaces,
  })
  if (error) return { data: null, problem: problem(error) }
  if (data === 'ok') return { data: true, problem: null }
  if (data === 'room_full' && area)
    return { data: null, problem: `An area can have ${TVS_IN_AN_AREA} TVs. Unpair one first.` }
  return {
    data: null,
    problem:
      REFUSED[String(data)] ??
      'That code is not right, or it has run out. Check the code on the TV now.',
  }
}

export async function nameTv(
  db: SupabaseClient,
  tvId: string,
  name: string,
): Promise<Answer<true>> {
  const { error } = await db.rpc('tv_rename', { p_tv_id: tvId, p_name: name })
  if (error) return { data: null, problem: problem(error) }
  return { data: true, problem: null }
}

export async function unpairTv(db: SupabaseClient, tvId: string): Promise<Answer<true>> {
  const { error } = await db.rpc('tv_unpair', { p_tv_id: tvId })
  if (error) return { data: null, problem: problem(error) }
  return { data: true, problem: null }
}
