// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/opinions/data.ts: reading a venue's Private Opinions, and marking one
 * handled (BUILD 4.1b).
 *
 * Why: the staff screen only draws. The last 200 opinions are enough for a
 * busy month at a big hotel; older ones stay in the database.
 *
 * Never: write to opinions directly (the database refuses; opinion_attend
 * does the mark, once, and logs it); read another venue's (RLS).
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Mood } from '@amara/shared'

export type Opinion = {
  id: string
  mood: Mood
  note: string | null
  created_at: string
  attended_at: string | null
  room: { number: string; name: string | null; area?: string | null } | null
  // The room a guest typed on a code in the restaurant or the gym. Not proof.
  said_room?: string | null
  // A hotel stay's guest; null for a restaurant's screen.
  stay: { guest: { name: string; phone: string | null } | null } | null
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (noConnection(m)) return NO_CONNECTION
  if (error.code === '42501') return 'Only front desk and admin access can mark an opinion handled.'
  return 'That did not work. Please try again.'
}

export async function listOpinions(
  db: SupabaseClient,
  venueId: string,
): Promise<Answer<Opinion[]>> {
  const { data, error } = await db
    .from('opinions')
    .select(
      'id, mood, note, created_at, attended_at, said_room, room:rooms(number, name, area), stay:stays(guest:guests(name, phone))',
    )
    .eq('venue_id', venueId)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as unknown as Opinion[], problem: null }
}

export async function markHandled(db: SupabaseClient, opinionId: string): Promise<Answer<string>> {
  const { data, error } = await db.rpc('opinion_attend', { p_opinion_id: opinionId })
  if (error) return { data: null, problem: problem(error) }
  return { data: String(data), problem: null }
}
