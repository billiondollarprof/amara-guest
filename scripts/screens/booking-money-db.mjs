// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/booking-money-db.mjs: the stand-in Supabase for booking-money.mjs.
 * It keeps bookings, payments and refunds the way 20261216170000_booking_money
 * and 20261216180000_transfer_unpaid do: what a booking has paid and what
 * holds it, a payment refused when the same is taken again within 3
 * minutes, a transfer refused once money is on the booking, a release
 * refused for a bad reason, a refund over what was paid, or a wrong PIN.
 *
 * Why: split from booking-money.mjs to keep each file under 500 lines.
 *
 * Never: hold a real guest. The names are made up.
 */
import { pinWord, USER, json } from './lib.mjs'
import { VENUE, day } from './hotel.mjs'

// ===== 1. A stand-in database ================================================
const rid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const ROOMS = [101, 102, 103, 104, 105, 106].map((n, i) => ({
  id: rid(600 + i),
  venue_id: VENUE.id,
  number: String(n),
  floor: '1',
  name: null,
  room_type_id: rid(700),
  archived_at: null,
}))
const roomOf = (n) => ROOMS.find((r) => r.number === String(n)).id
const NIGHT = 4500000
let next = 1
const newId = () => rid(900 + next++)
export const booking = (n, name, a, l) => ({
  id: newId(),
  room_id: roomOf(n),
  guest_name: name,
  guest_phone: null,
  arrives_on: day(a),
  leaves_on: day(l),
  source: 'front_desk',
  status: 'booked',
})
export const db = {
  role: 'front_desk',
  rule: 'part',
  bookings: [
    booking(101, 'Ada Test', 0, 2),
    booking(102, 'Bisi Test', 0, 1),
    booking(103, 'Chidi Test', 2, 4),
    booking(104, 'Dele Test', -3, -1),
    booking(105, 'Efe Test', 0, 1),
  ],
  payments: [],
  refunds: [],
  stays: [],
  calls: {},
  sent: {},
  slow: 0,
  unknown: [],
}
export const bk = (name) => db.bookings.find((b) => b.guest_name === name)
export const pay = (b, minor, by = 'someone') =>
  db.payments.push({ booking_id: b.id, amount_minor: minor, by, at: Date.now() })
pay(bk('Bisi Test'), NIGHT)
pay(bk('Chidi Test'), 2000000)
pay(bk('Dele Test'), NIGHT)

const nights = (b) => (new Date(b.leaves_on) - new Date(b.arrives_on)) / 86_400_000
const money = (b) => {
  const paid = db.payments
    .filter((p) => p.booking_id === b.id)
    .reduce((t, p) => t + p.amount_minor, 0)
  const refunded = db.refunds
    .filter((r) => r.booking_id === b.id)
    .reduce((t, r) => t + r.amount_minor, 0)
  const price = nights(b) * NIGHT
  const needs = db.rule === 'full' ? price : 1
  return {
    booking_id: b.id,
    price_minor: price,
    paid_minor: paid,
    refunded_minor: refunded,
    needs_minor: needs,
    held: paid - refunded >= needs,
    expired: b.leaves_on <= day(0),
  }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const count = (name, body) => {
  db.calls[name] = (db.calls[name] ?? 0) + 1
  db.sent[name] = body
}
const refuse = (route, message, code = '22023') => json(route, { code, message }, 400)
const stayFor = (b, name, phone) => {
  const stay = {
    id: newId(),
    room_id: b.room_id,
    visit_number: 1,
    checked_in_at: new Date().toISOString(),
    expected_checkout: b.leaves_on,
    night_price_minor: NIGHT,
    guest: { name, phone, gold_since: null },
  }
  db.stays.push(stay)
  return [{ stay_id: stay.id, visit_number: 1, gold: false }]
}

export async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const body = req.postDataJSON?.() ?? null
  const path = url.pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members')
    return json(route, [{ role: db.role, venue: { ...VENUE, booking_payment: db.rule } }])
  if (path === '/rest/v1/rooms') return json(route, ROOMS)
  if (path === '/rest/v1/stays') return json(route, db.stays)
  if (path === '/rest/v1/bookings') {
    const ids = url.searchParams.get('id')
    const open = db.bookings.filter((b) => b.status === 'booked')
    // bookingsByIds sends id=in.(...); listBookings sends leaves_on=gt.today.
    if (ids)
      return json(
        route,
        open.filter((b) => ids.includes(b.id)),
      )
    return json(
      route,
      open.filter((b) => b.leaves_on > day(0)),
    )
  }
  if (path === '/rest/v1/rpc/booking_states')
    return json(route, db.bookings.filter((b) => b.status === 'booked').map(money))
  if (path === '/rest/v1/rpc/booking_pay') {
    count('booking_pay', body)
    if (db.slow) await wait(db.slow)
    const b = db.bookings.find((x) => x.id === body.p_booking_id)
    if (!(body.p_amount_minor >= 1)) return refuse(route, 'bad_amount')
    const again = db.payments.some(
      (p) =>
        p.booking_id === b.id &&
        p.by === 'me' &&
        p.amount_minor === body.p_amount_minor &&
        Date.now() - p.at < 180_000,
    )
    if (again) return refuse(route, 'just_recorded', '23505')
    pay(b, body.p_amount_minor, 'me')
    return json(route, newId())
  }
  if (path === '/rest/v1/rpc/booking_arrive') {
    count('booking_arrive', body)
    const b = db.bookings.find((x) => x.id === body.p_booking_id)
    const m = money(b)
    if (!(body.p_amount_minor >= 1) && m.paid_minor - m.refunded_minor < 1)
      return refuse(route, 'needs_payment')
    b.status = 'checked_in'
    return json(route, stayFor(b, b.guest_name, b.guest_phone))
  }
  if (path === '/rest/v1/rpc/booking_transfer') {
    count('booking_transfer', body)
    if (db.slow) await wait(db.slow)
    const b = db.bookings.find((x) => x.id === body.p_booking_id)
    if (b.status !== 'booked') return refuse(route, 'booking_not_open', 'P0001')
    const m = money(b)
    if (m.held || m.paid_minor - m.refunded_minor > 0) return refuse(route, 'booking_paid', '23505')
    if (!(body.p_amount_minor >= 1)) return refuse(route, 'needs_payment')
    b.status = 'released'
    return json(route, stayFor(b, body.p_name, body.p_phone))
  }
  if (path === '/rest/v1/rpc/booking_release') {
    const b = db.bookings.find((x) => x.id === body.p_booking_id)
    const m = money(b)
    if (!['changed_mind', 'expired'].includes(body.p_reason)) return refuse(route, 'bad_reason')
    if (body.p_reason === 'expired' && !m.expired) return refuse(route, 'not_expired')
    if (body.p_refund_minor < 0 || body.p_refund_minor > m.paid_minor - m.refunded_minor)
      return refuse(route, 'bad_refund')
    if (body.p_refund_minor > 0 && !body.p_method) return refuse(route, 'bad_method')
    if (pinWord(body)) return json(route, pinWord(body))
    count('booking_release', body)
    if (body.p_refund_minor > 0)
      db.refunds.push({
        booking_id: b.id,
        amount_minor: body.p_refund_minor,
        method: body.p_method,
      })
    b.status = 'released'
    b.release_reason = body.p_reason
    return json(route, 'done')
  }
  if (path === '/rest/v1/rpc/booking_cancel') {
    count('booking_cancel', body)
    return refuse(route, 'has_money', '23505')
  }
  if (path === '/rest/v1/rpc/set_booking_rule') {
    count('set_booking_rule', body)
    if (db.role !== 'admin')
      return json(route, { code: '42501', message: 'Only admin access can do this' }, 403)
    db.rule = body.p_rule
    return json(route, null)
  }
  // The rest of Details reads nothing this script is about.
  if (req.method() === 'GET' && path.startsWith('/rest/v1/') && !path.includes('/rpc/'))
    return json(route, [])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, [])
  // Joining any waiting invite is read, not a change (BUILD A.2).
  if (path === '/rest/v1/rpc/team_accept') return json(route, 0)
  db.unknown.push(`${req.method()} ${path}`)
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}
