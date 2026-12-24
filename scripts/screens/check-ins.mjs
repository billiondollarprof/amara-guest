// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/check-ins.mjs: use Check-Ins and the Gold List in a real browser
 * as front desk, with a stand-in Supabase that counts visits the way the
 * database's check_in does.
 *
 * Checks: rooms open on Check-Ins, a free room checks a guest in with the
 * money paid now (none, no way of paying, or not a number is refused), no
 * name is refused, a bad phone is refused, Cancel saves nothing, a double tap
 * checks in once, the room shows the guest, Check out asks first and
 * Keep them in changes nothing, the third visit joins the Gold List, a
 * room taken meanwhile is refused in plain words, refresh keeps it all, an
 * emoji name is fine, no sideways scroll at any width.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/check-ins.mjs [folder for screenshots]
 */
import {
  asking,
  PIN,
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

const SHOTS = shotsFolder()
const site = serve()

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
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const room = (n, floor) => ({
  id: `00000000-0000-0000-0000-00000000r${n}`.slice(0, 36),
  venue_id: VENUE.id,
  number: String(n),
  floor,
  name: null,
  archived_at: null,
})
const db = {
  rooms: [room(101, '1'), room(102, '1'), room(103, '1'), room(201, '2')],
  guests: [],
  stays: [],
  calls: { check_in: 0, check_out: 0 },
  slow: 0,
}
let nextId = 1
const id = () => `00000000-0000-0000-0000-${String(nextId++).padStart(12, '0')}`
const eq = (url, key) => url.searchParams.get(key)?.replace(/^eq\./, '')
const clean = (p) => {
  const v = (p ?? '').replace(/[\s\-().]/g, '')
  if (v === '') return null
  const plus = v.replace(/^00/, '+').replace(/^0([1-9]\d{9})$/, '+234$1')
  return /^\+[1-9]\d{7,14}$/.test(plus) ? plus : 'bad'
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const body = req.postDataJSON?.() ?? null
  const path = url.pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: 'front_desk', venue: VENUE }])
  if (path === '/rest/v1/rooms') return json(route, db.rooms)
  if (path === '/rest/v1/stays')
    return json(
      route,
      db.stays
        .filter((s) => !s.checked_out_at)
        .map((s) => {
          const g = db.guests.find((x) => x.id === s.guest_id)
          return { ...s, guest: { name: g.name, phone: g.phone, gold_since: g.gold_since } }
        }),
    )
  if (path === '/rest/v1/guests')
    return json(
      route,
      db.guests.filter((g) => g.gold_since).sort((a, b) => b.visit_count - a.visit_count),
    )
  // A hotel's check in takes money (check_in_paid); the same check in.
  if (path === '/rest/v1/rpc/check_in' || path === '/rest/v1/rpc/check_in_paid') {
    db.calls.check_in++
    db.lastPay = path.endsWith('_paid') ? [body.p_amount_minor, body.p_method] : null
    if (path.endsWith('_paid') && !(body.p_amount_minor >= 1))
      return json(route, { code: '22023', message: 'needs_payment' }, 400)
    db.lastMeals = body.p_meals
    if (db.slow) await wait(db.slow)
    const phone = clean(body.p_phone)
    if (!body.p_name?.trim())
      return json(route, { code: '22023', message: 'The guest needs a name' }, 400)
    if (phone === 'bad')
      return json(route, { code: '22023', message: 'That phone number does not look right' }, 400)
    if (db.stays.some((s) => s.room_id === body.p_room_id && !s.checked_out_at))
      return json(route, { code: '23505', message: 'room_occupied' }, 409)
    let guest = phone && db.guests.find((g) => g.phone === phone)
    if (!guest) {
      guest = { id: id(), name: body.p_name, phone, visit_count: 0, gold_since: null }
      db.guests.push(guest)
    }
    guest.name = body.p_name
    guest.visit_count++
    guest.last_stay_at = new Date().toISOString()
    if (guest.visit_count >= 3 && !guest.gold_since) guest.gold_since = guest.last_stay_at
    const stay = {
      id: id(),
      room_id: body.p_room_id,
      guest_id: guest.id,
      visit_number: guest.visit_count,
      checked_in_at: new Date().toISOString(),
      checked_out_at: null,
    }
    db.stays.push(stay)
    return json(route, [
      { stay_id: stay.id, visit_number: stay.visit_number, gold: !!guest.gold_since },
    ])
  }
  if (path === '/rest/v1/rpc/check_out') {
    db.calls.check_out++
    const word = pinWord(body)
    if (word) return json(route, word)
    const stay = db.stays.find((s) => s.id === body.p_stay_id && !s.checked_out_at)
    if (!stay) return json(route, { code: '22023', message: 'That stay is not open' }, 400)
    stay.checked_out_at = new Date().toISOString()
    return json(route, 'done')
  }
  if (path === '/rest/v1/venue_photos') return json(route, [])
  if (path === '/rest/v1/bookings') return json(route, [])
  if (path === '/rest/v1/rpc/booking_states') return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

// ===== 2. As front desk ======================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
// The nudge to the room's TV after a check in or out (BUILD 3.3).
const nudges = []
await context.route(`${site.base}/api/tv/nudge`, (route) => {
  nudges.push({
    venueId: route.request().postDataJSON()?.venueId,
    auth: route.request().headers().authorization ?? '',
  })
  return json(route, { ok: true })
})
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const alert = () => page.locator('[role=dialog] [role=alert]').innerText()
const status = () => page.locator('main [role=status]').innerText()
const roomButton = (n) => page.locator('section[aria-label="Check-Ins"] button', { hasText: n })
// What the walk-in pays now, as the desk types it.
const pay = async (amount = '45000') => {
  await page
    .getByRole('dialog')
    .getByLabel(/Paid now/)
    .fill(amount)
  await page.getByRole('dialog').getByRole('button', { name: 'Cash' }).click()
}

await page.goto(`${site.base}/check-ins/`)
await page.getByRole('heading', { name: '0 of 4 rooms in use' }).waitFor()
check(true, 'Check-Ins shows every room free')
await shot('c1-check-ins')

// No name, then a bad phone, then Cancel.
await roomButton('101').click()
await page.getByRole('dialog').waitFor()
await page.getByRole('button', { name: 'Check in' }).click()
check((await alert()).includes('name'), 'no name is refused')
check(db.calls.check_in === 0, 'no name never reaches the database')
await page.getByLabel('Guest’s name').fill('Ada Test')
await page.getByLabel(/WhatsApp number/).fill('12')
await page.getByRole('button', { name: 'Check in' }).click()
check(
  (await alert()) === 'Please type how much was paid.' && db.calls.check_in === 0,
  'check in without money is refused, before the database',
)
await page
  .getByRole('dialog')
  .getByLabel(/Paid now/)
  .fill('45000')
await page.getByRole('button', { name: 'Check in' }).click()
check((await alert()) === 'Please pick how it was paid.', 'no way of paying is refused')
await page.getByLabel(/Paid now/).fill('lots')
await page.getByRole('dialog').getByRole('button', { name: 'Cash' }).click()
await page.getByRole('button', { name: 'Check in' }).click()
check((await alert()).includes('as a number'), 'an amount that is not a number is refused')
await pay()
await page.getByRole('button', { name: 'Check in' }).click()
check((await alert()).includes('phone number'), 'a bad phone is refused in plain words')
await shot('c2-check-in-window')
await page.getByRole('button', { name: 'Cancel' }).click()
check(db.stays.length === 0, 'Cancel saves nothing')

// A double tap checks in once.
db.slow = 400
const callsBefore = db.calls.check_in
await roomButton('101').click()
await page.getByLabel('Guest’s name').fill('  Ada   Test ')
await page.getByLabel(/WhatsApp number/).fill('0803 000 0001')
// The admin set no meal times, so the window asks for them.
check(
  (await page.getByRole('dialog').getByText('Breakfast', { exact: true }).count()) === 1 &&
    (await page.getByRole('dialog').getByText('Dinner', { exact: true }).count()) === 1,
  'the check in window asks for meals the admin has not set',
)
await page
  .getByRole('dialog')
  .getByRole('combobox', { name: 'Breakfast hours' })
  .selectOption({ label: '07:00 to 10:00' })
await pay('45,000')
const button = page.getByRole('button', { name: 'Check in' })
await button.click()
await button.click({ force: true, timeout: 500 }).catch(() => {})
await page.getByRole('dialog').waitFor({ state: 'detached' })
db.slow = 0
check(
  db.calls.check_in - callsBefore === 1,
  `a double tap checks in once (${db.calls.check_in - callsBefore} calls)`,
)
check(db.guests[0]?.phone === '+2348030000001', 'the phone is saved the standard way')
check(
  JSON.stringify(db.lastPay) === JSON.stringify([4500000, 'cash']),
  `the money paid is sent with the check in (${JSON.stringify(db.lastPay)})`,
)
await page.waitForTimeout(300)
check(
  nudges.length === 1 && nudges[0].venueId === VENUE.id && nudges[0].auth.startsWith('Bearer '),
  `a check in tells the venue's TVs to look, once, signed (${nudges.length})`,
)
check(
  JSON.stringify(db.lastMeals) === JSON.stringify({ breakfast: { from: '07:00', to: '10:00' } }),
  `only whole meals are sent with the check in (${JSON.stringify(db.lastMeals)})`,
)
check(
  (await status()) === 'Ada Test is in 101. First visit.',
  'the desk is told who is in which room',
)
check((await roomButton('101').innerText()).includes('Ada Test'), 'room 101 shows the guest')

// The next check in on this device starts with the same times.
await roomButton('102').click()
const chosen = (meal) =>
  page
    .getByRole('dialog')
    .getByRole('combobox', { name: `${meal} hours` })
    .evaluate((el) => el.selectedOptions[0].textContent)
check(
  (await chosen('Breakfast')) === '07:00 to 10:00' && (await chosen('Lunch')) !== '12:00 to 15:00',
  'the next check in remembers the times typed on this device',
)
await shot('c2b-check-in-meals')
await page.getByRole('button', { name: 'Cancel' }).click()

// Check out asks first, in the middle, with the PIN; Cancel changes nothing;
// a wrong PIN changes nothing and says so.
await roomButton('101').click()
check(
  await asking(page).getByText('Check out Ada Test?').isVisible(),
  'check out asks first, in the middle',
)
check(await page.getByLabel('Your PIN').isVisible(), 'check out asks for the PIN')
await shot('c3-check-out-window')
// The window fits whole on a small phone, upright and on its side.
for (const [w, h] of [
  [320, 568],
  [568, 320],
  [844, 390],
]) {
  await page.setViewportSize({ width: w, height: h })
  const box = await asking(page).boundingBox()
  check(
    box.x >= 0 && box.y >= 0 && box.x + box.width <= w && box.y + box.height <= h,
    `the PIN window fits whole at ${w} by ${h}`,
  )
  if (w === 568) await shot('c3b-check-out-window-sideways')
}
await page.setViewportSize({ width: 390, height: 844 })
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!db.stays[0].checked_out_at && db.calls.check_out === 0, 'Cancel changes nothing')
await roomButton('101').click()
await typePin(page, '1111')
await asking(page).getByText('That PIN is not right').waitFor()
check(!db.stays[0].checked_out_at, 'a wrong PIN changes nothing, and says so')
// The box keeps its place: the PIN can be typed again at once, no tap first.
await page.keyboard.type(PIN)
await asking(page).waitFor({ state: 'detached' })
check(!!db.stays[0].checked_out_at, 'the right PIN checks the guest out')
await page.waitForTimeout(300)
check(
  nudges.length === 2 && nudges.every((n) => n.venueId === VENUE.id),
  `check out tells the TVs too; a refused check in never does (${nudges.length})`,
)
check((await roomButton('101').innerText()).includes('Free'), 'room 101 is free again')

// Visits two and three: the third joins the Gold List.
for (const [n, line] of [
  ['102', 'Ada Test is in 102. Second visit.'],
  ['103', 'Ada Test is in 103. Visit 3, and now on the Gold List.'],
]) {
  const open = db.stays.find((s) => !s.checked_out_at)
  if (open) open.checked_out_at = new Date().toISOString()
  await page.reload()
  await roomButton(n).click()
  await page.getByLabel('Guest’s name').fill('Ada Test')
  await page.getByLabel(/WhatsApp number/).fill('+234 803 000 0001')
  await pay()
  await page.getByRole('button', { name: 'Check in' }).click()
  await page.getByRole('dialog').waitFor({ state: 'detached' })
  check((await status()) === line, `visit line: ${line}`)
}
check(db.guests.length === 1, 'one guest, however the phone was typed')
check(
  (await roomButton('103').innerText()).toLowerCase().includes('gold list'),
  'the room shows Gold List',
)

// A room taken meanwhile (from another desk) is refused in plain words.
db.stays.push({
  id: id(),
  room_id: db.rooms[3].id,
  guest_id: db.guests[0].id,
  visit_number: 9,
  checked_in_at: new Date().toISOString(),
  checked_out_at: null,
})
await roomButton('201').click()
await page.getByLabel('Guest’s name').fill('Bola 🌴 Test')
await pay()
await page.getByRole('button', { name: 'Check in' }).click()
check((await alert()).includes('already has a guest'), 'a room taken meanwhile is refused')
await page.keyboard.press('Escape')
check(!(await page.getByRole('dialog').isVisible()), 'Escape closes the window')
await roomButton('201').filter({ hasText: 'Ada Test' }).waitFor()
check(true, 'closing the window shows the room as taken')
db.stays.pop()

// An emoji name, no phone, is fine.
await page.reload()
await roomButton('201').click()
await page.getByLabel('Guest’s name').fill('Bola 🌴 Test')
await pay()
await page.getByRole('button', { name: 'Check in' }).click()
await page.getByRole('dialog').waitFor({ state: 'detached' })
check((await roomButton('201').innerText()).includes('Bola 🌴 Test'), 'an emoji name is fine')

// Refresh keeps it all.
await page.reload()
await page.getByRole('heading', { name: '2 of 4 rooms in use' }).waitFor()
check(true, 'a refresh shows 2 rooms in use')

// The Gold List.
await page.goto(`${site.base}/home/`)
await page
  .getByRole('navigation', { name: 'Quick actions' })
  .getByRole('link', { name: 'Gold List' })
  .click()
await page.getByRole('heading', { name: '1 guest', exact: true }).waitFor()
check((await page.locator('main li').innerText()).includes('3 visits'), 'the Gold List shows Ada')
await shot('c4-gold-list')
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 3. Widths =============================================================
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/check-ins/`)
  await page.getByRole('heading', { name: /rooms in use$/ }).waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  {
    const faults = await layoutWordFaults(page)
    check(faults.length === 0, `nothing wraps or spills at ${width} (${faults.join(' | ')})`)
  }
  const tabs = await page.locator('nav[aria-label="Screens"] a:visible').count()
  check(tabs === 3, `the front desk's 3 places along the bottom at ${width} (${tabs})`)
  const last = await page.locator('nav[aria-label="Screens"] a:visible').last().boundingBox()
  check(last && last.x + last.width <= width, `every tab shows whole at ${width}`)
  const tops = await page
    .locator('section[aria-label="Check-Ins"] button span:first-child')
    .evaluateAll((spans) => spans.slice(0, 3).map((s) => Math.round(s.getBoundingClientRect().top)))
  check(width < 600 || new Set(tops).size === 1, `room numbers on one line at ${width} (${tops})`)
  if (width === 320) {
    await shot('c5-320')
    await roomButton('102').click()
    const box = await page.getByRole('dialog').boundingBox()
    check(box && box.x >= 0 && box.x + box.width <= width, 'the window fits a 320 screen')
    await page.keyboard.press('Escape')
  }
}
await page.setViewportSize({ width: 1280, height: 900 })
await shot('c6-desktop')

await browser.close()
site.close()
finish('check-ins')
