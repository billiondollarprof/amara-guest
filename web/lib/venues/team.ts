// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/team.ts: the team at a venue and its invites (BUILD A.2, A.3).
 *
 * Inviting: an admin gives an email and a job. The person signs in with
 * that email (the sign in code proves it is theirs), and acceptInvites,
 * run before the venues load, puts them on the team. Email is who they are
 * (Anthony, 2026-12-15).
 *
 * Never: decide who may change whom here. The database does
 * (20261215070000_team.sql); shared/access.ts only keeps the screen honest.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Job } from '@amara/shared'

// ===== 1. Shapes =============================================================
export type Member = {
  user_id: string
  email: string
  role: Job
  admin_access: boolean
  joined_at: string
  removed_at: string | null
  is_me: boolean
}

export type Invite = {
  id: string
  email: string
  role: Job
  admin_access: boolean
  invited_at: string
}

// An invite waits this long (private.invite_open).
export const INVITE_DAYS = 14

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (m.includes('fetch') || m.includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (m.includes('already_on_team')) return 'That person is already on the team.'
  if (error.code === '23505') return 'That email already has an invite waiting.'
  if (m.includes('too_many_invites'))
    return 'That is a lot of invites in one hour. Please try again a little later.'
  if (error.code === '23514') return 'Please check the email address.'
  if (m.includes('their own')) return 'Nobody changes their own job. Ask another admin.'
  if (m.includes('for a manager')) return 'Only the owner can do this for a manager.'
  if (m.includes('changes the owner')) return 'Nobody changes the owner.'
  if (error.code === '42501')
    return 'Only the owner, a manager or a supervisor with admin access can do this.'
  if (error.code === '22023') return 'That has already changed. The list is up to date now.'
  return 'That did not save. Please try again.'
}

const done = (error: { message?: string; code?: string } | null): Answer<true> =>
  error ? { data: null, problem: problem(error) } : { data: true, problem: null }

// ===== 2. Joining, and being taken off =======================================
// Run once after sign in, before the venues load. A failure here must not
// stop anyone working, so it only reports how many joined.
export async function acceptInvites(db: SupabaseClient): Promise<number> {
  const { data, error } = await db.rpc('team_accept')
  return error ? 0 : Number(data ?? 0)
}

// The venues that took this person off, newest first.
export async function goneFrom(db: SupabaseClient): Promise<string[]> {
  const { data, error } = await db.rpc('team_gone')
  if (error || !data) return []
  return (data as { venue_name: string }[]).map((r) => r.venue_name)
}

// ===== 3. The list ===========================================================
export async function listTeam(db: SupabaseClient, venueId: string): Promise<Answer<Member[]>> {
  const { data, error } = await db.rpc('team_list', { p_venue_id: venueId })
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as Member[], problem: null }
}

// Invites still waiting: not taken, not taken back, under 14 days old.
export async function listInvites(db: SupabaseClient, venueId: string): Promise<Answer<Invite[]>> {
  const since = new Date(Date.now() - INVITE_DAYS * 86_400_000).toISOString()
  const { data, error } = await db
    .from('venue_invites')
    .select('id, email, role, admin_access, invited_at')
    .eq('venue_id', venueId)
    .is('accepted_at', null)
    .is('cancelled_at', null)
    .gt('invited_at', since)
    .order('invited_at', { ascending: false })
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as Invite[], problem: null }
}

// ===== 4. Changes ============================================================
export async function invite(
  db: SupabaseClient,
  venueId: string,
  email: string,
  role: Job,
  adminAccess: boolean,
): Promise<Answer<true>> {
  const { error } = await db.rpc('team_invite', {
    p_venue_id: venueId,
    p_email: email,
    p_role: role,
    p_admin_access: adminAccess,
  })
  return done(error)
}

export async function cancelInvite(db: SupabaseClient, inviteId: string): Promise<Answer<true>> {
  const { error } = await db.rpc('team_cancel_invite', { p_invite_id: inviteId })
  return done(error)
}

export async function changeMember(
  db: SupabaseClient,
  venueId: string,
  userId: string,
  role: Job,
  adminAccess: boolean,
): Promise<Answer<true>> {
  const { error } = await db.rpc('team_change', {
    p_venue_id: venueId,
    p_user_id: userId,
    p_role: role,
    p_admin_access: adminAccess,
  })
  return done(error)
}

export async function removeMember(
  db: SupabaseClient,
  venueId: string,
  userId: string,
): Promise<Answer<true>> {
  const { error } = await db.rpc('team_remove', { p_venue_id: venueId, p_user_id: userId })
  return done(error)
}

export async function restoreMember(
  db: SupabaseClient,
  venueId: string,
  userId: string,
): Promise<Answer<true>> {
  const { error } = await db.rpc('team_restore', { p_venue_id: venueId, p_user_id: userId })
  return done(error)
}

// ===== 5. Words ==============================================================
// A light check before sending; the database has the last word.
export function tidyEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase()
  if (email.length < 3 || email.length > 254) return null
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null
}
