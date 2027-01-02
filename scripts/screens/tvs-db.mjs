// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tvs-db.mjs: the database stood in for tv.mjs and tv-rooms.mjs: a
 * hotel with four rooms, and the TVs paired with them. `staff` holds who is
 * signed in and what was sent.
 */
import { USER, json } from './lib.mjs'

export const room = {
  id: '00000000-0000-0000-0000-0000000000r1'.slice(0, 36),
  venue_id: '00000000-0000-0000-0000-0000000000b1',
  number: '101',
  floor: '1',
  name: null,
  archived_at: null,
}
export const ROOMS = [
  room,
  { ...room, id: '00000000-0000-0000-0000-0000000000c2', number: '102' },
  { ...room, id: '00000000-0000-0000-0000-0000000000c3', number: '201', floor: '2' },
  { ...room, id: '00000000-0000-0000-0000-0000000000c4', number: '202', floor: '2' },
]
export const VENUE = {
  id: room.venue_id,
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  wifi_name: null,
  wifi_password: null,
  breakfast_from: null,
  breakfast_to: null,
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
export const staff = { role: 'admin', tvs: [], pairCalls: 0, sent: null, ahead: 0, areas: [] }
export const made = (room_id, name = null) => ({
  tv_id: `tv-${++staff.pairCalls}`,
  room_id,
  name,
  paired_at: new Date().toISOString(),
  // Ahead: the page's clock is put 12 minutes on in tv.mjs, part 4.
  last_seen_at: new Date(Date.now() + staff.ahead).toISOString(),
})

export async function supabase(route) {
  if (staff.dead) return route.abort()
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postDataJSON?.() ?? null
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: staff.role, venue: VENUE }])
  if (path === '/rest/v1/rooms' && req.method() === 'PATCH') {
    const id = new URL(req.url()).searchParams.get('id').replace('eq.', '')
    const row = staff.areas.find((a) => a.id === id)
    Object.assign(row, body)
    return json(route, [row])
  }
  if (path === '/rest/v1/rpc/tv_area') {
    staff.wanted = body
    if (body.p_name && staff.areas.some((a) => a.number === body.p_name))
      return json(route, { code: '23505', message: 'name_taken' }, 409)
    const usual = { gym: 'Gym', restaurant: 'Restaurant', adverts: 'Adverts' }
    const id = `00000000-0000-0000-0000-0000000000a${staff.areas.length + 1}`
    const number = body.p_name ?? usual[body.p_area]
    staff.areas.push({ ...room, id, number, floor: null, area: body.p_area })
    return json(route, id)
  }
  if (path === '/rest/v1/rooms') return json(route, [...ROOMS, ...staff.areas])
  if (path === '/rest/v1/stays') return json(route, [])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, staff.tvs)
  if (path === '/rest/v1/rpc/tv_pair_room') {
    staff.sent = body
    const tv = made(body.p_room_id, body.p_name)
    if (body.p_code !== 'KMRTXH') return json(route, 'wrong_code')
    const old = staff.tvs.find((t) => t.tv_id === body.p_replace)
    if (body.p_replace && !old) return json(route, 'tv_gone')
    staff.tvs = [
      ...staff.tvs.filter((t) => t !== old),
      { ...tv, name: tv.name ?? old?.name ?? null },
    ]
    if (staff.lose) {
      staff.lose = false
      return route.abort()
    }
    return json(route, 'ok')
  }
  if (path === '/rest/v1/rpc/tv_rename') {
    staff.tvs = staff.tvs.map((t) => (t.tv_id === body.p_tv_id ? { ...t, name: body.p_name } : t))
    return json(route, null)
  }
  if (path === '/rest/v1/rpc/tv_unpair') {
    staff.tvs = staff.tvs.filter((t) => t.tv_id !== body.p_tv_id)
    return json(route, null)
  }
  // What else Check-Ins and Removed read.
  if (
    /venue_photos|room_types|payments|charges|guests|bookings/.test(path) &&
    req.method() === 'GET'
  )
    return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}
