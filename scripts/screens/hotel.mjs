// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/hotel.mjs: one made up hotel, The Palm Court, with 8 rooms, 3
 * guests in and 2 on the Gold List, and a stand-in Supabase that answers
 * for it. Home's click-through and the align walk both use it.
 *
 * Never: a real guest's name or number. Every name ends in "Test".
 */
import { USER, json } from './lib.mjs'

// ===== 1. The hotel ==========================================================
export const VENUE = {
  id: '00000000-0000-0000-0000-0000000000b1',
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
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
export const rooms = [101, 102, 103, 104, 105, 106, 201, 202].map((n, i) => ({
  id: id(100 + i),
  venue_id: VENUE.id,
  number: String(n),
  floor: String(n).charAt(0),
  name: null,
  archived_at: null,
}))
export const ago = (h) => new Date(Date.now() - h * 3_600_000).toISOString()
// One room type, so In house has a bill to show.
export const SUITE = {
  id: 'type-suite',
  name: 'Suite',
  price_minor: 12000000,
  sort_order: 0,
  archived_at: null,
}

export const stays = [
  {
    id: id(1),
    room_id: rooms[2].id,
    visit_number: 1,
    checked_in_at: ago(2),
    expected_checkout: null,
    night_price_minor: 12000000,
    guest: { name: 'Ada Test', phone: '+2348030000001', gold_since: null },
  },
  {
    id: id(2),
    room_id: rooms[0].id,
    visit_number: 4,
    checked_in_at: ago(30),
    expected_checkout: null,
    night_price_minor: null,
    guest: { name: 'Bola Test', phone: '+2348030000002', gold_since: ago(900) },
  },
  {
    id: id(3),
    room_id: rooms[6].id,
    visit_number: 2,
    checked_in_at: ago(0.2),
    expected_checkout: null,
    night_price_minor: 12000000,
    guest: { name: 'Chidi Test', phone: null, gold_since: null },
  },
]
// Bookings (BUILD B.2): room 105 booked from today, 202 from in 3 days.
export const day = (n) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date())
  const moment = new Date(`${today}T00:00:00Z`)
  moment.setUTCDate(moment.getUTCDate() + n)
  return moment.toISOString().slice(0, 10)
}
export const bookings = [
  {
    id: id(20),
    room_id: rooms[4].id,
    guest_name: 'Dayo Test',
    guest_phone: '+2348030000004',
    arrives_on: day(0),
    leaves_on: day(2),
    source: 'front_desk',
  },
  {
    id: id(21),
    room_id: rooms[7].id,
    guest_name: 'Funmi Test',
    guest_phone: null,
    arrives_on: day(3),
    leaves_on: day(5),
    source: 'front_desk',
  },
]
export const gold = [
  {
    id: id(10),
    name: 'Bola Test',
    phone: '+2348030000002',
    visit_count: 4,
    gold_since: ago(900),
    last_stay_at: ago(30),
  },
  {
    id: id(11),
    name: 'Efe Test',
    phone: null,
    visit_count: 3,
    gold_since: ago(100),
    last_stay_at: ago(100),
  },
]

// Two Private Opinions: one unhappy and not yet handled, one happy.
export const opinions = [
  {
    id: 'op-1',
    mood: 2,
    note: 'The air conditioning was loud at night.',
    created_at: ago(3),
    attended_at: null,
    room: { number: '102', name: null },
    stay: { guest: { name: 'Bo Test', phone: '+2348030000003' } },
  },
  {
    id: 'op-2',
    mood: 5,
    note: 'Lovely staff, thank you.',
    created_at: ago(20),
    attended_at: null,
    room: { number: '101', name: null },
    stay: { guest: { name: 'Ada Test' } },
  },
]

// The arrivals chart (guest_arrivals): made up counts for each period, on
// Lagos time. The week has 18 guests against 16, busiest on its sixth day.
export const ARRIVALS = {
  day: { values: [0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 3, 0, 1, 0, 2, 0, 0, 1, 0, 0, 0, 0, 0, 0] },
  week: { values: [2, 3, 1, 2, 3, 6, 1], earlier: [2, 2, 2, 2, 2, 3, 3] },
  month: { values: Array.from({ length: 30 }, (_, i) => (i * 7) % 5) },
  year: { values: [40, 35, 52, 48, 60, 71, 66, 80, 58, 49, 62, 70] },
}
function lagosNow() {
  return new Date(Date.now() + 3_600_000)
}
export function arrivalRows(period) {
  const now = lagosNow()
  const pad = (n) => String(n).padStart(2, '0')
  const stamp = (d) =>
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:00:00`
  const set = ARRIVALS[period]
  const count = set.values.length
  const starts = (offset) =>
    Array.from({ length: count }, (_, i) => {
      const d = new Date(now)
      d.setUTCMinutes(0, 0, 0)
      if (period === 'day') d.setUTCHours(i - offset * 24)
      else if (period === 'year') {
        d.setUTCHours(0)
        d.setUTCDate(1)
        d.setUTCMonth(d.getUTCMonth() - (count - 1 - i) - offset * count)
      } else {
        d.setUTCHours(0)
        d.setUTCDate(d.getUTCDate() - (count - 1 - i) - offset * count)
      }
      return stamp(d)
    })
  const earlier = set.earlier ?? set.values.map((v) => Math.max(0, v - 1))
  return [
    ...starts(1).map((s, i) => ({ starts: s, arrivals: earlier[i], earlier: true })),
    ...starts(0).map((s, i) => ({ starts: s, arrivals: set.values[i], earlier: false })),
  ]
}

// ===== 2. A stand-in Supabase for it =========================================
// newHotel() gives a fresh copy whose rows a test can change, and answer(),
// the function to hand to context.route.
export function newHotel() {
  const db = {
    role: 'admin',
    rooms,
    stays,
    gold,
    tvs: [
      {
        tv_id: 'tv-1',
        name: null,
        room_id: rooms[0].id,
        paired_at: ago(50),
        last_seen_at: ago(0.1),
      },
    ],
  }
  db.answer = async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path === '/auth/v1/user') return json(route, USER)
    if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
    if (path === '/rest/v1/venue_members')
      return json(route, [{ role: db.role, full_name: db.name ?? null, venue: VENUE }])
    if (path === '/rest/v1/rpc/guest_arrivals') {
      const period = JSON.parse(req.postData() ?? '{}').p_period
      return db.arrivalsFail
        ? json(route, { message: 'no' }, 500)
        : json(route, arrivalRows(period))
    }
    if (path === '/rest/v1/rooms') return json(route, db.rooms)
    if (path === '/rest/v1/stays') return json(route, db.stays)
    if (path === '/rest/v1/guests') return json(route, db.gold)
    if (path === '/rest/v1/rpc/room_tvs') return json(route, db.tvs)
    if (path === '/rest/v1/room_types') return json(route, [SUITE])
    if (path === '/rest/v1/payments') return json(route, db.payments ?? [])
    if (path === '/rest/v1/stay_charges') return json(route, db.charges ?? [])
    if (path === '/rest/v1/bookings') return json(route, db.bookings ?? bookings)
    if (path === '/rest/v1/rpc/booking_states') return json(route, db.bookingStates ?? [])
    if (path === '/rest/v1/venue_photos') return json(route, [])
    if (path === '/rest/v1/venue_hook_keys') return json(route, [])
    if (path === '/rest/v1/hook_events') return json(route, [])
    if (path === '/rest/v1/opinions') return json(route, db.opinions ?? opinions)
    if (path === '/rest/v1/concierge_requests') return json(route, db.requests ?? [])
    if (path === '/rest/v1/rpc/concierge_done') {
      const at = new Date().toISOString()
      const which = JSON.parse(req.postData() ?? '{}').p_request_id
      for (const r of db.requests ?? []) if (r.id === which) r.done_at = at
      return json(route, at)
    }
    // History (OPEN 52, 2b): one cash and one POS payment this shift.
    if (path === '/rest/v1/rpc/activity_list')
      return json(route, [
        {
          id: 1,
          at: ago(1),
          actor_id: USER.id,
          actor: 'Ada Test',
          action: 'check_in',
          detail: null,
          room: null,
          about: null,
          own: false,
        },
      ])
    if (path === '/rest/v1/rpc/my_shift_start') return json(route, ago(0.3))
    if (path === '/rest/v1/rpc/takings_people') return json(route, [])
    if (path === '/rest/v1/rpc/takings')
      return json(route, {
        total: 16845600,
        count: 2,
        by_method: [
          { key: 'cash', count: 1, amount: 4500000 },
          { key: 'pos', count: 1, amount: 12345600 },
        ],
        by_purpose: [{ key: 'room', count: 2, amount: 16845600 }],
        payments: [
          {
            id: 'p1',
            at: ago(0.1),
            room: '101',
            guest: 'Ada Test',
            method: 'cash',
            purpose: 'room',
            amount: 4500000,
            taken_by: 'Me',
          },
          {
            id: 'p2',
            at: ago(0.2),
            room: '103',
            guest: 'Obi Test',
            method: 'pos',
            purpose: 'room',
            amount: 12345600,
            taken_by: 'Me',
          },
        ],
      })
    return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
  }
  return db
}

// ===== 3. A made up restaurant, for the screens only a restaurant has ========
// The Saffron Table: two screens, one paired, and a short menu.
export const RESTAURANT = {
  ...VENUE,
  id: '00000000-0000-0000-0000-0000000000c1',
  name: 'The Saffron Table',
  kind: 'restaurant',
}
export function newRestaurant() {
  const screens = [
    { id: id(300), number: 'Main hall', floor: 'Ground floor', name: null, archived_at: null },
    { id: id(301), number: 'Bar', floor: 'Ground floor', name: null, archived_at: null },
  ]
  const dish = (n, section, name, price_minor, extra = {}) => ({
    id: id(400 + n),
    section,
    name,
    price_minor,
    note: null,
    sold_out: false,
    sort_order: n,
    archived_at: null,
    ...extra,
  })
  const dishes = [
    dish(1, 'Starters', 'Peppered snail', 600000, { sold_out: true }),
    dish(2, 'Mains', 'Jollof rice and chicken', 450000, { note: 'Smoky party jollof' }),
    dish(3, 'Drinks', 'Chapman', 250000),
  ]
  const tvs = [
    {
      tv_id: 'tv-1',
      name: null,
      room_id: screens[0].id,
      paired_at: ago(50),
      last_seen_at: ago(0.1),
    },
  ]
  return {
    answer: async (route) => {
      const path = new URL(route.request().url()).pathname
      if (path === '/auth/v1/user') return json(route, USER)
      if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
      if (path === '/rest/v1/venue_members')
        return json(route, [{ role: 'admin', venue: RESTAURANT }])
      if (path === '/rest/v1/rooms') return json(route, screens)
      if (path === '/rest/v1/dishes') return json(route, dishes)
      if (path === '/rest/v1/rpc/room_tvs') return json(route, tvs)
      if (path === '/rest/v1/venue_photos') return json(route, [])
      if (path === '/rest/v1/opinions') return json(route, [])
      return json(route, { message: `not stood in: ${path}` }, 404)
    },
  }
}
