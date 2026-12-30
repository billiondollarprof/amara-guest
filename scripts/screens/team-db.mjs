// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/team-db.mjs: the stand-in Supabase for Team (team.mjs and
 * positions.mjs). It keeps one made up hotel's team and invites, and
 * answers the way 20261215070000_team.sql, 20261215090000_invite_ticks.sql
 * and 20261215150000_positions.sql do: who may invite whom, titles and
 * areas kept (no owner job); and 20261223140000_admin_place.sql: your own
 * job changes your screens, your own admin access stays, and the log.
 *
 * Never: a real person's name or email. Every one here is made up.
 */
import { USER, json, pinWord } from './lib.mjs'

export const VENUE = {
  id: '00000000-0000-0000-0000-0000000000c1',
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const day = '2026-12-01T09:00:00Z'
export const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString()
export const TICKS = {
  admin: [true, true, true, true, true],
  manager: [true, true, true, true, true],
  supervisor: [false, true, true, false, false],
  front_desk: [true, true, false, true, false],
}
export const ticks = (role) => {
  const [can_desk, can_guests, can_all, can_pair, admin_access] = TICKS[role] ?? [
    false,
    false,
    false,
    false,
    false,
  ]
  return { can_desk, can_guests, can_all, can_pair, admin_access }
}
export const person = (user_id, email, role, full_name = null) => ({
  user_id,
  email,
  full_name,
  role,
  ...ticks(role),
  joined_at: day,
  removed_at: null,
})
export const db = {
  me: { role: 'admin', ...ticks('admin') },
  gone: false,
  team: [
    person(USER.id, USER.email, 'admin', 'Amaka Nwosu'),
    person('u-manager', 'manager@palm.test', 'manager', 'Ngozi Ade'),
    person('u-desk', 'desk@palm.test', 'front_desk'),
    { ...person('u-old', 'old@palm.test', 'bar', 'Emeka Obi'), removed_at: ago(40) },
  ],
  invites: [
    {
      id: 'i-old',
      email: 'late@palm.test',
      full_name: 'Bola Late',
      role: 'housekeeping',
      ...ticks('housekeeping'),
      invited_at: ago(20),
      cancelled_at: null,
    },
  ],
  calls: [],
  // The activity log, newest first (tests add their own lines).
  log: [],
}
const note = (action, about, more = {}) =>
  db.log.unshift({
    id: Math.max(0, ...db.log.map((l) => l.id)) + 1,
    at: new Date().toISOString(),
    actor_id: USER.id,
    actor: db.team.find((t) => t.user_id === USER.id)?.full_name ?? USER.email,
    action,
    detail: null,
    amount_minor: null,
    room: null,
    about: about?.full_name ?? about?.email ?? null,
    own: about?.user_id === USER.id,
    ...more,
  })
const isAdmin = () => ['admin', 'manager'].includes(db.me.role) || db.me.admin_access
const seesAll = () => isAdmin() || db.me.can_all
const refuse = (route, message, code = '42501') => json(route, { code, message }, 400)
// An admin gives any job; a manager gives all but manager and admin
// (private.team_may, 20261221100000_no_owner.sql).
const mayFor = (role) =>
  isAdmin() &&
  (!['manager', 'admin'].includes(role) || [db.me.role, db.me.home_role].includes('admin'))
const open = (i) => !i.cancelled_at && Date.parse(i.invited_at) > Date.now() - 14 * 86_400_000

export async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postData() ? JSON.parse(req.postData()) : {}
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/rpc/team_accept') return json(route, 0)
  if (path === '/rest/v1/rpc/team_gone')
    return json(route, db.gone ? [{ venue_name: VENUE.name }] : [])
  if (path === '/rest/v1/venue_members')
    return json(route, db.gone ? [] : [{ ...db.me, venue: VENUE }])
  if (
    [
      '/rest/v1/dishes',
      '/rest/v1/concierge_requests',
      '/rest/v1/hook_events',
      '/rest/v1/venue_hook_keys',
      '/rest/v1/departments',
      '/rest/v1/rooms',
      '/rest/v1/room_types',
      '/rest/v1/venue_photos',
      '/rest/v1/stays',
    ].includes(path) ||
    [
      '/rest/v1/guests',
      '/rest/v1/payments',
      '/rest/v1/stay_charges',
      '/rest/v1/rpc/room_tvs',
    ].includes(path)
  )
    return json(route, [])
  if (path === '/rest/v1/rpc/team_list') {
    if (!seesAll()) return refuse(route, 'Only someone who sees everything can see the team')
    return json(
      route,
      db.team.map((m) => ({ ...m, is_me: m.user_id === USER.id })),
    )
  }
  if (path === '/rest/v1/rpc/activity_list') {
    if (!seesAll()) return refuse(route, 'Only someone who sees everything can see the log')
    return json(
      route,
      db.log
        .filter((l) => !body.p_person || l.actor_id === body.p_person)
        .filter((l) => !body.p_before || l.id < body.p_before)
        .slice(0, 50),
    )
  }
  if (path === '/rest/v1/venue_invites')
    return json(route, seesAll() ? [...db.invites].reverse() : [])
  if (path.startsWith('/rest/v1/rpc/team_')) db.calls.push({ path, body })
  if (path === '/rest/v1/rpc/team_invite_position') {
    if (!mayFor(body.p_role))
      return refuse(route, 'Only an admin can do this for a manager or an admin')
    if (db.refuseManagers && body.p_role === 'manager')
      return refuse(route, 'too_many_managers', '23514')
    if (!body.p_full_name || body.p_full_name.trim().length < 2)
      return refuse(route, 'full_name', '23514')
    if (db.invites.some((i) => open(i) && i.email === body.p_email))
      return refuse(route, 'duplicate key value', '23505')
    const id = `i-${db.invites.length + 1}`
    db.invites.push({
      id,
      email: body.p_email,
      full_name: body.p_full_name.trim(),
      role: body.p_role,
      admin_access: body.p_admin,
      can_desk: body.p_desk,
      can_guests: body.p_guests,
      can_all: body.p_all,
      can_pair: body.p_pair,
      invited_at: new Date().toISOString(),
      cancelled_at: null,
      title: body.p_title,
      areas: body.p_areas,
    })
    return json(route, id)
  }
  if (path === '/rest/v1/rpc/team_cancel_invite') {
    db.invites.find((i) => i.id === body.p_invite_id).cancelled_at = new Date().toISOString()
    return json(route, null)
  }
  const m = db.team.find((t) => t.user_id === body.p_user_id)
  if (['team_update_position', 'team_remove', 'team_restore'].some((n) => path.endsWith(n))) {
    if (path.endsWith('team_remove') && pinWord(body)) return json(route, pinWord(body))
    if (m && m.user_id === USER.id && !path.endsWith('team_update_position'))
      return refuse(route, 'Nobody removes themselves')
    const mine = m?.user_id === USER.id && path.endsWith('team_update_position')
    if (mine && !body.p_admin && !['manager', 'admin'].includes(body.p_role))
      return refuse(route, 'own_admin')
    if (!m || !(mine ? isAdmin() : mayFor(m.home_role ?? m.role)))
      return refuse(route, 'Only an admin can do this for a manager or an admin')
    if (path.endsWith('team_update_position')) {
      if (![m.role, m.home_role].includes(body.p_role) && !mayFor(body.p_role))
        return refuse(route, 'Only an admin can do this for a manager or an admin')
      const top = ['manager', 'admin']
      if (body.p_role !== m.role) note('job_changed', m, { detail: body.p_role })
      if (body.p_admin !== m.admin_access) note(body.p_admin ? 'admin_given' : 'admin_taken', m)
      Object.assign(m, {
        home_role: top.includes(body.p_role)
          ? null
          : mine && top.includes(m.role)
            ? m.role
            : body.p_admin
              ? (m.home_role ?? null)
              : null,
        title: body.p_title,
        areas: body.p_areas,
        full_name: body.p_full_name ?? m.full_name,
        role: body.p_role,
        can_desk: body.p_desk,
        can_guests: body.p_guests,
        can_all: body.p_all,
        can_pair: body.p_pair,
        admin_access: body.p_admin,
      })
      // Your own row is what your own screens are drawn from.
      if (mine) {
        const { role, home_role, can_desk, can_guests, can_all, can_pair, admin_access } = m
        db.me = { ...db.me, role, home_role, can_desk, can_guests, can_all, can_pair, admin_access }
      }
    }
    if (path.endsWith('team_remove')) {
      m.removed_at = new Date().toISOString()
      note('member_removed', m)
    }
    if (path.endsWith('team_restore')) m.removed_at = null
    return json(route, path.endsWith('team_remove') ? 'done' : null)
  }
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}
