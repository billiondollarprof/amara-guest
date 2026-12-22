// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/in-house-db.mjs: the stand-in Supabase for in-house.mjs. It takes
 * payments the way record_payment does, charges the way add_charge does,
 * and refuses a check out while anything is owed, as private.check_out does
 * (20261216070000_guest_bill). Split from in-house.mjs to stay under 500
 * lines; moved unchanged apart from the exports.
 *
 * The names are made up. Never a real guest here.
 */
import { USER, json, pinWord } from './lib.mjs'

// ===== 1. A stand-in database ================================================
const VENUE = {
  id: '00000000-0000-0000-0000-0000000000b1',
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  wifi_name: null,
  wifi_password: null,
  breakfast_from: null,
  breakfast_to: null,
  lunch_from: null,
  lunch_to: null,
  dinner_from: null,
  dinner_to: null,
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const SUITE = {
  id: 't-suite',
  name: 'Suite',
  price_minor: 12000000,
  sort_order: 0,
  archived_at: null,
}
const room = (n, type) => ({
  id: `room-${n}`,
  number: String(n),
  floor: String(n)[0],
  name: null,
  room_type_id: type,
  archived_at: null,
})
// Ada came 2 days ago; Bo today, in a room with no type; Chi yesterday.
const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString()
const stay = (id, roomId, name, phone, days, price) => ({
  id,
  room_id: roomId,
  visit_number: 1,
  checked_in_at: ago(days),
  expected_checkout: null,
  night_price_minor: price,
  discount_kind: null,
  discount_value: null,
  discount_note: null,
  checked_out_at: null,
  guest: { name, phone, gold_since: null },
})
export const db = {
  rooms: [room(101, 't-suite'), room(102, null), room(201, 't-suite')],
  stays: [
    stay('s-ada', 'room-101', 'Ada Test', '+2348030000001', 2, 12000000),
    stay('s-bo', 'room-102', 'Bo Test', null, 0, null),
    stay('s-chi', 'room-201', 'Chi Test', '+2348030000003', 1, 12000000),
  ],
  payments: [],
  charges: [],
  role: 'front_desk',
  calls: 0,
  slow: 0,
}
let nextId = 1
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// What a stay owes, as private.bill_owed counts it: nights in Lagos at the
// stay's price, plus the charges on, less the payments for the bill.
const lagosDay = (d) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date(d))
function owedBy(s) {
  const came = Date.parse(lagosDay(s.checked_in_at))
  const until = Date.parse(s.expected_checkout ?? lagosDay(Date.now()))
  const nights = Math.max(1, Math.round((until - came) / 86_400_000))
  const room = nights * (s.night_price_minor ?? 0)
  const on = db.charges.filter((c) => c.stay_id === s.id && !c.archived_at)
  const paid = db.payments.filter((p) => p.stay_id === s.id && p.purpose === 'room')
  const sum = (rows) => rows.reduce((n, r) => n + r.amount_minor, 0)
  const total = room + sum(on)
  const off =
    s.discount_kind === 'percent'
      ? Math.round((total * s.discount_value) / 100)
      : s.discount_kind === 'amount'
        ? Math.min(s.discount_value, total)
        : 0
  return Math.max(0, total - off - sum(paid))
}

export async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const body = req.postDataJSON?.() ?? null
  const path = url.pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: db.role, venue: VENUE }])
  if (path === '/rest/v1/rooms') return json(route, db.rooms)
  if (path === '/rest/v1/room_types') return json(route, [SUITE])
  if (path === '/rest/v1/guests') return json(route, [])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, [])
  if (path === '/rest/v1/stays')
    return json(
      route,
      db.stays.filter((s) => !s.checked_out_at),
    )
  if (path === '/rest/v1/payments') {
    const ids = (url.searchParams.get('stay_id') ?? '').replace(/^in\.\(|\)$/g, '').split(',')
    return json(
      route,
      db.payments.filter((p) => ids.includes(p.stay_id)),
    )
  }
  if (path === '/rest/v1/stay_charges') {
    const ids = (url.searchParams.get('stay_id') ?? '').replace(/^in\.\(|\)$/g, '').split(',')
    return json(
      route,
      db.charges.filter((c) => ids.includes(c.stay_id) && !c.archived_at),
    )
  }
  if (path === '/rest/v1/rpc/add_charge') {
    db.chargeCalls = (db.chargeCalls ?? 0) + 1
    if (db.slow) await wait(db.slow)
    const made = {
      id: `c-${nextId++}`,
      stay_id: body.p_stay_id,
      what: body.p_what,
      area: body.p_area,
      amount_minor: body.p_amount_minor,
      added_at: new Date().toISOString(),
      archived_at: null,
    }
    db.charges.push(made)
    return json(route, made.id)
  }
  if (path === '/rest/v1/rpc/remove_charge') {
    if (db.role === 'front_desk') return json(route, { code: '42501', message: 'admin' }, 403)
    const word = pinWord(body)
    if (word) return json(route, word)
    db.charges.find((c) => c.id === body.p_charge_id).archived_at = new Date().toISOString()
    return json(route, 'done')
  }
  if (path === '/rest/v1/rpc/set_discount') {
    const word = pinWord(body)
    if (word) return json(route, word)
    const s = db.stays.find((x) => x.id === body.p_stay_id)
    s.discount_kind = body.p_kind
    s.discount_value = body.p_value
    s.discount_note = body.p_note
    db.discounts = (db.discounts ?? 0) + 1
    return json(route, 'done')
  }
  if (path === '/rest/v1/rpc/clear_discount') {
    const word = pinWord(body)
    if (word) return json(route, word)
    const s = db.stays.find((x) => x.id === body.p_stay_id)
    s.discount_kind = s.discount_value = s.discount_note = null
    return json(route, 'done')
  }
  if (path === '/rest/v1/rpc/check_out_owing') {
    if (db.role === 'front_desk') return json(route, { code: '42501', message: 'admin' }, 403)
    const word = pinWord(body)
    if (word) return json(route, word)
    db.leftOwing = (db.leftOwing ?? 0) + 1
    db.stays.find((x) => x.id === body.p_stay_id).checked_out_at = new Date().toISOString()
    return json(route, 'done')
  }
  if (path === '/rest/v1/rpc/check_out') {
    const s0 = db.stays.find((x) => x.id === body.p_stay_id)
    if (owedBy(s0) > 0) {
      db.refusedOwes = (db.refusedOwes ?? 0) + 1
      return json(route, 'owes')
    }
    const word = pinWord(body)
    if (word) return json(route, word)
    db.checkouts = (db.checkouts ?? 0) + 1
    const s = db.stays.find((x) => x.id === body.p_stay_id)
    s.checked_out_at = new Date().toISOString()
    return json(route, 'done')
  }
  if (path === '/rest/v1/rpc/set_checkout') {
    const s = db.stays.find((x) => x.id === body.p_stay_id)
    s.expected_checkout = body.p_day
    return json(route, null)
  }
  if (path === '/rest/v1/rpc/record_payment') {
    db.calls++
    if (db.slow) await wait(db.slow)
    const recent = db.payments.find(
      (p) =>
        p.stay_id === body.p_stay_id &&
        p.amount_minor === body.p_amount_minor &&
        Date.now() - Date.parse(p.taken_at) < 180_000,
    )
    if (recent) return json(route, { code: '23505', message: 'just_recorded' }, 409)
    const made = {
      id: `p-${nextId++}`,
      stay_id: body.p_stay_id,
      amount_minor: body.p_amount_minor,
      method: body.p_method,
      purpose: body.p_purpose,
      note: body.p_note,
      taken_at: new Date().toISOString(),
    }
    db.payments.push(made)
    return json(route, made.id)
  }
  if (path === '/rest/v1/venue_photos') return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}
