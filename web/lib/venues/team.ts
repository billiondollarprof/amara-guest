// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/team.ts: the team at a venue and its invites (BUILD A.2, A.3).
 *
 * Inviting, the Rhema way (OPEN.md 45): an admin gives a full name, an
 * email, a job and the access ticks. The person signs in with
 * that email (the sign in code proves it is theirs), and acceptInvites,
 * run before the venues load, puts them on the team. Email is who they are
 * (Anthony, 2026-12-15).
 *
 * Never: decide who may change whom here. The database does
 * (20261215070000_team.sql); shared/access.ts only keeps the screen honest.
 */
import { appAddress } from '@amara/shared'
import { NO_CONNECTION, noConnection, within } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import { pinDoor } from '@/lib/auth/pin-door'
import type { Area, Job, Ticks } from '@amara/shared'

// ===== 1. Shapes =============================================================
export type Member = {
  user_id: string
  email: string
  full_name: string | null
  role: Job
  admin_access: boolean
  can_desk: boolean
  can_guests: boolean
  can_all: boolean
  can_pair: boolean
  joined_at: string
  removed_at: string | null
  is_me: boolean
  // A manager's title and a supervisor's areas (OPEN.md 48).
  title: string | null
  areas: Area[]
  // The job they switched away from for now (20261223140000_admin_place).
  home_role?: 'admin' | 'manager' | null
}

export type Invite = {
  id: string
  email: string
  full_name: string | null
  role: Job
  admin_access: boolean
  can_desk: boolean | null
  can_guests: boolean | null
  can_all: boolean | null
  can_pair: boolean | null
  invited_at: string
  cancelled_at: string | null
  title: string | null
  areas: Area[]
}

// An invite waits this long (private.invite_open).
export const INVITE_DAYS = 14
// Expired and cancelled invitations stay on the list this long, so an admin
// sees them and can send them again (Rhema's Invitations, studied).
export const INVITE_SHOWN_DAYS = 30

export type InviteState = 'waiting' | 'expired' | 'cancelled'

export function inviteState(i: Invite, now = Date.now()): InviteState {
  if (i.cancelled_at) return 'cancelled'
  return Date.parse(i.invited_at) + INVITE_DAYS * 86_400_000 > now ? 'waiting' : 'expired'
}

// Whole days left on a waiting invite, at least 1.
export function daysLeft(i: Invite, now = Date.now()): number {
  const left = Date.parse(i.invited_at) + INVITE_DAYS * 86_400_000 - now
  return Math.max(1, Math.ceil(left / 86_400_000))
}

// The ticks a person has, in the shape the screens use.
export function ticksOf(row: {
  admin_access: boolean
  can_desk: boolean | null
  can_guests: boolean | null
  can_all: boolean | null
  can_pair: boolean | null
}): Ticks {
  return {
    desk: row.can_desk === true,
    guests: row.can_guests === true,
    all: row.can_all === true,
    pair: row.can_pair === true,
    admin: row.admin_access,
  }
}

// The link in an invitation: sign in, with their email already typed in.
// Typing the email by hand works the same (the invite waits for the email).
export function inviteLink(email: string): string {
  const origin = typeof location === 'undefined' ? '' : location.origin
  return `${appAddress(origin)}/sign-in/?email=${encodeURIComponent(email)}`
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (noConnection(m)) return NO_CONNECTION
  if (m.includes('already_on_team')) return 'That person is already on the team.'
  if (m.includes('own_admin')) return 'Only another admin can take your admin access off.'
  if (m.includes('last_admin'))
    return 'Someone must always have admin access. Make another person an admin first.'
  if (m.includes('too_many_managers')) return 'A venue has up to 3 managers.'
  if (error.code === '23505') return 'That email already has an invite waiting.'
  if (m.includes('too_many_invites'))
    return 'That is a lot of invites in one hour. Please try again a little later.'
  if (error.code === '23514') return 'Please check the email address.'
  if (m.includes('full_name')) return 'Please type their full name.'
  if (m.includes('removes themselves')) return 'You cannot take yourself off. Ask another admin.'
  if (m.includes('for a manager')) return 'Only an admin can do this for a manager or an admin.'
  if (error.code === '42501') return 'Only someone with admin access can do this.'
  if (error.code === '22023') return 'That has already changed. The list is up to date now.'
  return 'That did not work. Please try again.'
}

const done = (error: { message?: string; code?: string } | null): Answer<true> =>
  error ? { data: null, problem: problem(error) } : { data: true, problem: null }

// ===== 2. Joining, and being taken off =======================================
// Run once after sign in, before the venues load. A failure here must not
// stop anyone working, so it only reports how many joined.
export async function acceptInvites(db: SupabaseClient): Promise<number> {
  // On a connection that hangs, the hotel opens without it; the next opening
  // asks again.
  const answer = await within(db.rpc('team_accept'))
  return answer === 'slow' || answer.error ? 0 : Number(answer.data ?? 0)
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

// Invitations not taken yet, from the last 30 days: waiting, expired or
// cancelled. Only the newest for each email, so sending again replaces the
// old line instead of adding a second.
export async function listInvites(db: SupabaseClient, venueId: string): Promise<Answer<Invite[]>> {
  const since = new Date(Date.now() - INVITE_SHOWN_DAYS * 86_400_000).toISOString()
  const { data, error } = await db
    .from('venue_invites')
    .select(
      'id, email, full_name, role, admin_access, can_desk, can_guests, can_all, can_pair, invited_at, cancelled_at, title, areas',
    )
    .eq('venue_id', venueId)
    .is('accepted_at', null)
    .gt('invited_at', since)
    .order('invited_at', { ascending: false })
  if (error) return { data: null, problem: problem(error) }
  const seen = new Set<string>()
  const newest = ((data ?? []) as Invite[]).filter((i) => {
    if (seen.has(i.email)) return false
    seen.add(i.email)
    return true
  })
  return { data: newest, problem: null }
}

// ===== 4. Changes ============================================================
export type Invitation = {
  email: string
  fullName: string
  role: Job
  ticks: Ticks
  // Only for a manager; only for a supervisor. Left out means none.
  title?: string | null
  areas?: Area[]
}

export async function invite(
  db: SupabaseClient,
  venueId: string,
  person: Invitation,
): Promise<Answer<true>> {
  const { error } = await db.rpc('team_invite_position', {
    p_venue_id: venueId,
    p_email: person.email,
    p_full_name: person.fullName,
    p_role: person.role,
    p_desk: person.ticks.desk,
    p_guests: person.ticks.guests,
    p_all: person.ticks.all,
    p_admin: person.ticks.admin,
    p_title: person.role === 'manager' ? (person.title ?? null) : null,
    p_areas: person.role === 'supervisor' ? (person.areas ?? []) : [],
    p_pair: person.ticks.pair,
  })
  return done(error)
}

export async function cancelInvite(db: SupabaseClient, inviteId: string): Promise<Answer<true>> {
  const { error } = await db.rpc('team_cancel_invite', { p_invite_id: inviteId })
  return done(error)
}

// A name left empty keeps the name they have.
export async function changeMember(
  db: SupabaseClient,
  venueId: string,
  userId: string,
  change: { fullName: string; role: Job; ticks: Ticks; title?: string | null; areas?: Area[] },
): Promise<Answer<true>> {
  const { error } = await db.rpc('team_update_position', {
    p_venue_id: venueId,
    p_user_id: userId,
    p_full_name: change.fullName.trim() || null,
    p_role: change.role,
    p_desk: change.ticks.desk,
    p_guests: change.ticks.guests,
    p_all: change.ticks.all,
    p_admin: change.ticks.admin,
    p_title: change.role === 'manager' ? (change.title ?? null) : null,
    p_areas: change.role === 'supervisor' ? (change.areas ?? []) : [],
    p_pair: change.ticks.pair,
  })
  return done(error)
}

// With the person's PIN (20261216050000_pin_actions).
export async function removeMember(
  db: SupabaseClient,
  venueId: string,
  userId: string,
  pin: string,
): Promise<Answer<true>> {
  const door = await pinDoor(
    db,
    'team_remove',
    { p_venue_id: venueId, p_user_id: userId },
    pin,
    problem,
  )
  if (door.problem !== null) return { data: null, problem: door.problem }
  return { data: true, problem: null }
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
// A full name: two letters at least, at most 80 (the database checks too).
export function tidyName(raw: string): string | null {
  const name = raw.trim().replace(/\s+/g, ' ')
  return name.length >= 2 && name.length <= 80 ? name : null
}

// How a person is named on the list: their name, or their email.
export function nameOf(row: { full_name: string | null; email: string }): string {
  return row.full_name?.trim() || row.email
}

// A light check before sending; the database has the last word.
export function tidyEmail(raw: string): string | null {
  const email = raw.trim().toLowerCase()
  if (email.length < 3 || email.length > 254) return null
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : null
}
