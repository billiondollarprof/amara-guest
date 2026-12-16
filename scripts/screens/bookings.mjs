// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/bookings.mjs: use Bookings inside Check-Ins in a real browser as
 * front desk (BUILD B.2), with a stand-in Supabase that keeps the bookings
 * the way the database's book, booking_change, booking_cancel and
 * booking_check_in do.
 *
 * Checks: the Bookings tab shows today's arrivals then the rest, with the
 * count; a room booked tonight says Booked with the guest's name; the tab
 * survives a refresh; New booking refuses no name and no room; Tomorrow
 * and 3 nights give the right leaving day and send the right days; a
 * double tap books once; more than 8 free rooms are typed, not buttons;
 * Change opens filled in and saves; Cancel booking asks first and Keep the
 * booking sends nothing; a clash refused by the database shows in plain
 * words; Check in from the booking takes the money paid now (refused
 * without it) and the room shows the guest; a supervisor who only looks sees no New booking; no sideways
 * scroll at any width, and the form fits a 320 screen.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/bookings.mjs [folder for screenshots]
 */
import {
  asking,
  pinWord,
  typePin,
  SUPA,
  USER,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
  layoutWordFaults,
} from './lib.mjs'
import { VENUE, day } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. A stand-in database ================================================
const rid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const room = (n, i) => ({
  id: rid(500 + i),
  venue_id: VENUE.id,
  number: String(n),
  floor: String(n).charAt(0),
  name: null,
  archived_at: null,
})
const ROOMS = [101, 102, 103, 104, 105, 106, 201, 202, 203, 204].map(room)
const byNumber = (n) => ROOMS.find((r) => r.number === String(n))
let nextId = 1
const id = () => rid(900 + nextId++)

const db = {
  role: { role: 'front_desk' },
  stays: [],
  bookings: [
    {
      id: id(),
      room_id: byNumber(105).id,
      guest_name: 'Dayo Test',
      guest_phone: '+2348030000005',
      arrives_on: day(0),
      leaves_on: day(2),
      source: 'front_desk',
      status: 'booked',
    },
    {
      id: id(),
      room_id: byNumber(202).id,
      guest_name: 'Funmi Test',
      guest_phone: null,
      arrives_on: day(3),
      leaves_on: day(5),
      source: 'front_desk',
      status: 'booked',
    },
  ],
  calls: {},
  sent: {},
  slow: 0,
  freeLimit: 6,
  refuse: null,
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const count = (name, body) => {
  db.calls[name] = (db.calls[name] ?? 0) + 1
  db.sent[name] = body
}
const clash = (roomId, arrives, leaves, except) =>
  db.bookings.some(
    (b) =>
      b.status === 'booked' &&
      b.id !== except &&
      b.room_id === roomId &&
      b.arrives_on < leaves &&
      arrives < b.leaves_on,
  ) || db.stays.some((s) => s.room_id === roomId && arrives <= day(0))

async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const body = req.postDataJSON?.() ?? null
  const path = url.pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ ...db.role, venue: VENUE }])
  if (path === '/rest/v1/rooms') return json(route, ROOMS)
  if (path === '/rest/v1/venue_photos') return json(route, [])
  if (path === '/rest/v1/stays') return json(route, db.stays)
  if (path === '/rest/v1/bookings')
    return json(
      route,
      db.bookings
        .filter((b) => b.status === 'booked' && b.leaves_on > day(0))
        .sort((a, b) => a.arrives_on.localeCompare(b.arrives_on)),
    )
  if (path === '/rest/v1/rpc/rooms_free') {
    count('rooms_free', body)
    const free = ROOMS.filter((r) => !clash(r.id, body.p_arrives, body.p_leaves))
    return json(
      route,
      free.slice(0, db.freeLimit).map((r) => ({ room_id: r.id })),
    )
  }
  if (path === '/rest/v1/rpc/book') {
    count('book', body)
    if (db.slow) await wait(db.slow)
    if (db.refuse) return json(route, { code: 'P0001', message: db.refuse }, 400)
    if (clash(body.p_room_id, body.p_arrives, body.p_leaves))
      return json(route, { code: 'P0001', message: 'room_booked' }, 400)
    const b = {
      id: id(),
      room_id: body.p_room_id,
      guest_name: body.p_name.trim().replace(/\s+/g, ' '),
      guest_phone: body.p_phone,
      arrives_on: body.p_arrives,
      leaves_on: body.p_leaves,
      source: 'front_desk',
      status: 'booked',
    }
    db.bookings.push(b)
    return json(route, b.id)
  }
  if (path === '/rest/v1/rpc/booking_change') {
    count('booking_change', body)
    const b = db.bookings.find((x) => x.id === body.p_booking_id)
    if (clash(body.p_room_id, body.p_arrives, body.p_leaves, b.id))
      return json(route, { code: 'P0001', message: 'room_booked' }, 400)
    Object.assign(b, {
      room_id: body.p_room_id,
      guest_name: body.p_name,
      guest_phone: body.p_phone,
      arrives_on: body.p_arrives,
      leaves_on: body.p_leaves,
    })
    return json(route, null)
  }
  if (path === '/rest/v1/rpc/booking_cancel') {
    if (pinWord(body)) return json(route, pinWord(body))
    count('booking_cancel', body)
    db.bookings.find((x) => x.id === body.p_booking_id).status = 'cancelled'
    return json(route, 'done')
  }
  // Nothing paid on these bookings, no price (booking-money.mjs does money).
  if (path === '/rest/v1/rpc/booking_states')
    return json(
      route,
      db.bookings
        .filter((b) => b.status === 'booked')
        .map((b) => ({
          booking_id: b.id,
          price_minor: null,
          paid_minor: 0,
          refunded_minor: 0,
          needs_minor: 1,
          held: false,
          expired: b.leaves_on <= day(0),
        })),
    )
  if (path === '/rest/v1/rpc/booking_arrive') {
    count('booking_check_in', body)
    if (!(body.p_amount_minor >= 1))
      return json(route, { code: '22023', message: 'needs_payment' }, 400)
    if (db.slow) await wait(db.slow)
    const b = db.bookings.find((x) => x.id === body.p_booking_id)
    if (!b || b.status !== 'booked')
      return json(route, { code: 'P0001', message: 'booking_not_open' }, 400)
    b.status = 'checked_in'
    const stay = {
      id: id(),
      room_id: b.room_id,
      visit_number: 1,
      checked_in_at: new Date().toISOString(),
      expected_checkout: b.leaves_on,
      night_price_minor: null,
      guest: { name: b.guest_name, phone: b.guest_phone, gold_since: null },
    }
    db.stays.push(stay)
    return json(route, [{ stay_id: stay.id, visit_number: 1, gold: false }])
  }
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

// ===== 2. As front desk ======================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const dialog = () => page.getByRole('dialog')
const alert = () => page.locator('[role=dialog] [role=alert]').innerText()
const status = () => page.locator('main [role=status]').innerText()
const roomButton = (n) =>
  page.locator('[role=tabpanel] button').filter({ hasText: new RegExp(`^${n}`) })
const bookingsTab = () => page.getByRole('tab', { name: /Bookings/ })
const list = (name) =>
  page
    .locator('section[aria-label="Bookings"] ul')
    .nth(name === 'due' ? 0 : 1)
    .innerText()

await page.goto(`${site.base}/check-ins/`)
await page.getByRole('tab', { name: 'Rooms' }).waitFor()
check((await bookingsTab().innerText()) === 'Bookings (1)', 'the Bookings tab counts who is due')
const booked = await roomButton(105).innerText()
check(
  booked.includes('Dayo Test') && /booked/i.test(booked),
  `a room booked tonight says Booked, with the guest (${booked.replace(/\n/g, ' ')})`,
)
check(!/booked/i.test(await roomButton(202).innerText()), 'a later booking leaves the room free')
await shot('b1-rooms-with-booking')

// The Bookings tab, and a refresh stays on it.
await bookingsTab().click()
await page.waitForURL(/#bookings$/)
check((await list('due')).includes('Dayo Test'), 'Arriving today lists Dayo')
check((await list('due')).includes('Tap to check in'), 'the desk is told to tap to check in')
check(
  (await list('later')).includes('Funmi Test') && (await list('later')).includes('2 nights'),
  'Coming up lists Funmi with the nights',
)
await page.reload()
await page.getByRole('heading', { name: 'Arriving today' }).waitFor()
check((await bookingsTab().getAttribute('aria-selected')) === 'true', 'a refresh stays on Bookings')
await shot('b2-bookings-tab')

// New booking: no name, then no room, then Cancel.
await page.getByRole('button', { name: 'New booking' }).click()
await dialog().waitFor()
await page.getByRole('button', { name: 'Book the room' }).click()
check((await alert()).includes('name'), 'no name is refused')
await page.getByLabel('Guest’s name').fill('Ese Test')
await page.getByRole('button', { name: 'Book the room' }).click()
check((await alert()).includes('room'), 'no room is refused')
check(!db.calls.book, 'nothing refused reaches the database')
await page.getByRole('button', { name: 'Cancel', exact: true }).click()
check(!(await dialog().isVisible()), 'Cancel shuts the form')
check(!db.calls.book, 'Cancel books nothing')

// Tomorrow, 3 nights, a free room, a double tap.
await page.getByRole('button', { name: 'New booking' }).click()
await page.getByLabel('Guest’s name').fill('  Ese   Test ')
await page.getByLabel(/WhatsApp number/).fill('0803 000 0009')
await dialog().getByRole('radio', { name: 'Tomorrow' }).click()
await dialog().getByRole('radio', { name: '3', exact: true }).click()
const leaving = await dialog().locator('[aria-live=polite]').innerText()
check(leaving.includes('3 nights'), `the leaving line counts the nights (${leaving})`)
const roomGroup = dialog().getByRole('radiogroup', { name: 'Room' })
await roomGroup.waitFor()
const offered = await roomGroup.getByRole('radio').allInnerTexts()
check(
  !offered.includes('105') && offered.length <= 8,
  `the rooms offered are buttons, without one booked those nights (${offered.join(' ')})`,
)
await roomGroup.getByRole('radio', { name: '101' }).click()
await shot('b3-new-booking')
db.slow = 400
const save = page.getByRole('button', { name: 'Book the room' })
await save.click()
await save.click({ force: true, timeout: 500 }).catch(() => {})
await dialog().waitFor({ state: 'detached' })
db.slow = 0
check(db.calls.book === 1, `a double tap books once (${db.calls.book})`)
check(
  db.sent.book.p_arrives === day(1) &&
    db.sent.book.p_leaves === day(4) &&
    db.sent.book.p_room_id === byNumber(101).id,
  `tomorrow for 3 nights is sent as those days (${db.sent.book.p_arrives} to ${db.sent.book.p_leaves})`,
)
check(
  (await status()).startsWith('Booked: Ese Test, 101, arriving tomorrow, 3 nights'),
  `the desk is told what was booked (${await status()})`,
)
check((await list('later')).includes('Ese Test'), 'the new booking is in Coming up')

// More than 8 free rooms: typed, not a wall of buttons.
db.freeLimit = 99
await page.getByRole('button', { name: 'New booking' }).click()
await page.getByLabel('Guest’s name').fill('Femi Test')
const typed = dialog().getByPlaceholder(/Type the room number/)
await typed.waitFor()
check(
  (await dialog().getByRole('radiogroup', { name: 'Room' }).count()) === 0,
  'more than 8 free rooms are found by typing',
)
await typed.fill('999')
await page.getByRole('button', { name: 'Book the room' }).click()
check((await alert()).includes('room'), 'a room number that is not free is refused')
await typed.fill('203')
// A clash the screen could not see is refused by the database in plain words.
db.refuse = 'room_booked'
await page.getByRole('button', { name: 'Book the room' }).click()
await dialog().getByRole('alert').waitFor()
check(
  (await alert()) === 'That room is already booked for some of those nights.',
  `a clash is refused in plain words (${await alert()})`,
)
db.refuse = null
await page.getByRole('button', { name: 'Cancel', exact: true }).click()
db.freeLimit = 6

// Change opens filled in, and saves the new nights.
await page.locator('section[aria-label="Bookings"] button', { hasText: 'Funmi Test' }).click()
await dialog().getByRole('heading', { name: 'Funmi Test' }).waitFor()
check(
  (await dialog().getByRole('button', { name: 'Check in' }).count()) === 0,
  'a booking for another day cannot be checked in yet',
)
await shot('b4-booking-window')
await dialog().getByRole('button', { name: 'Change' }).click()
await dialog().getByRole('heading', { name: 'Change the booking' }).waitFor()
check(
  (await page.getByLabel('Guest’s name').inputValue()) === 'Funmi Test',
  'Change opens with the name filled in',
)
const ownRoom = dialog()
  .getByRole('radiogroup', { name: 'Room' })
  .getByRole('radio', { name: '202' })
await ownRoom.waitFor()
check((await ownRoom.getAttribute('aria-checked')) === 'true', 'Change keeps the booked room')
await dialog().getByRole('radio', { name: '4', exact: true }).click()
await page.getByRole('button', { name: 'Save the change' }).click()
await dialog().waitFor({ state: 'detached' })
check(
  db.sent.booking_change?.p_leaves === day(7) && db.sent.booking_change?.p_arrives === day(3),
  `Change saves the new nights (${db.sent.booking_change?.p_leaves})`,
)
// The list reloads after the save, so wait for it rather than read once.
await page
  .locator('section[aria-label="Bookings"] ul')
  .nth(1)
  .getByText('4 nights')
  .waitFor({ timeout: 5000 })
  .catch(() => {})
check((await list('later')).includes('4 nights'), 'the list shows the new nights')

// Cancel booking asks first, in the middle, with the PIN; Cancel there
// sends nothing.
await page.locator('section[aria-label="Bookings"] button', { hasText: 'Funmi Test' }).click()
await dialog().getByRole('button', { name: 'Cancel booking' }).click()
check(
  (await asking(page).getByRole('heading').innerText()).includes('Cancel Funmi Test’s booking?'),
  'Cancel booking asks first',
)
await shot('b5-cancel-asks')
await asking(page).getByRole('button', { name: 'Cancel', exact: true }).click()
check(!db.calls.booking_cancel, 'Cancel sends nothing')
await dialog().getByRole('button', { name: 'Cancel booking' }).click()
await typePin(page)
await dialog().waitFor({ state: 'detached' })
check(db.calls.booking_cancel === 1, 'Cancel the booking cancels it once')
check(!(await list('later')).includes('Funmi Test'), 'the cancelled booking leaves the list')
check((await status()).includes('Funmi Test’s booking is cancelled'), 'the desk is told')

// Check in from the booking: nothing typed again but the money paid now.
await page.locator('section[aria-label="Bookings"] button', { hasText: 'Dayo Test' }).click()
await dialog().getByRole('heading', { name: 'Dayo Test' }).waitFor()
const checkIn = dialog().getByRole('button', { name: 'Check in' })
await checkIn.click()
check(
  (await alert()) === 'Please type how much was paid.' && !db.calls.booking_check_in,
  'an unpaid booking does not check in without money',
)
await dialog()
  .getByLabel(/Paid now/)
  .fill('45000')
await dialog().getByRole('button', { name: 'Cash' }).click()
db.slow = 400
await checkIn.click()
await checkIn.click({ force: true, timeout: 500 }).catch(() => {})
await dialog().waitFor({ state: 'detached' })
db.slow = 0
check(db.calls.booking_check_in === 1, `a double tap checks in once (${db.calls.booking_check_in})`)
check(
  db.sent.booking_check_in.p_amount_minor === 4500000 &&
    db.sent.booking_check_in.p_method === 'cash',
  'the money paid at the door is sent with the check in',
)
check((await status()).includes('Dayo Test is in 105'), `the desk is told (${await status()})`)
check((await bookingsTab().innerText()) === 'Bookings', 'nobody is left due')
await page.getByRole('tab', { name: 'Rooms' }).click()
const inRoom = await roomButton(105).innerText()
check(
  inRoom.includes('Dayo Test') && !/booked/i.test(inRoom),
  `room 105 now shows the guest in (${inRoom.replace(/\n/g, ' ')})`,
)
await shot('b6-checked-in')
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 3. Widths =============================================================
await bookingsTab().click()
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  {
    const faults = await layoutWordFaults(page)
    check(faults.length === 0, `nothing wraps or spills at ${width} (${faults.join(' | ')})`)
  }
  if (width === 320) {
    await page.getByRole('button', { name: 'New booking' }).click()
    await dialog().waitFor()
    const box = await dialog().boundingBox()
    check(box && box.x >= 0 && box.x + box.width <= width, 'the form fits a 320 screen')
    await shot('b7-form-320')
    const line = await dialog().locator('[aria-live=polite]').innerText()
    check(line === 'Leaving tomorrow, 1 night.', `the day reads as part of the sentence (${line})`)
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  }
}
await page.setViewportSize({ width: 1280, height: 900 })
await shot('b8-bookings-desktop')

// ===== 4. A supervisor who only looks ========================================
db.role = { role: 'supervisor', can_desk: false, can_guests: true }
db.bookings.push({
  id: id(),
  room_id: byNumber(106).id,
  guest_name: 'Gbenga Test',
  guest_phone: null,
  arrives_on: day(0),
  leaves_on: day(1),
  source: 'front_desk',
  status: 'booked',
})
const looker = await context.newPage()
await looker.goto(`${site.base}/home/`)
await looker.goto(`${site.base}/check-ins/#bookings`)
await looker.getByRole('heading', { name: 'Arriving today' }).waitFor()
check(
  (await looker.getByRole('button', { name: 'New booking' }).count()) === 0,
  'a supervisor who only looks sees no New booking',
)
await looker.locator('section[aria-label="Bookings"] button', { hasText: 'Gbenga Test' }).click()
check(
  (await looker.getByRole('dialog').getByRole('button', { name: 'Check in' }).count()) === 0 &&
    (await looker.getByRole('dialog').getByRole('button', { name: 'Cancel booking' }).count()) ===
      0,
  'and cannot check in or cancel from the booking',
)

await browser.close()
site.close()
finish('bookings')
