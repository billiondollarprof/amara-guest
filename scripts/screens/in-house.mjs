// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/in-house.mjs: use In house in a real browser as front desk, with
 * a stand-in Supabase that takes payments the way record_payment does.
 *
 * Checks: Home's In house card opens In house and one guest; the list shows
 * each guest's room, due out and what they owe; search by name, room and
 * phone; a guest's window shows phone, check in, due out and the bill;
 * changing the checkout; taking a payment for the room (amount starts at
 * what is owed) and for an extra; a double tap takes one payment; a
 * repeat within 3 minutes is refused in plain words; no amount or no
 * method is refused; Cancel takes nothing; a refresh keeps it; a guest
 * with no price says where to set it; checking out from the guest's window
 * (in the middle, with the PIN; a warning when the room is unpaid; Cancel
 * and a wrong PIN send nothing); widths
 * 320 to 1920.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/in-house.mjs [folder for screenshots]
 */
import {
  SUPA,
  USER,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
  asking,
  pinWord,
  typePin,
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
  checked_out_at: null,
  guest: { name, phone, gold_since: null },
})
const db = {
  rooms: [room(101, 't-suite'), room(102, null), room(201, 't-suite')],
  stays: [
    stay('s-ada', 'room-101', 'Ada Test', '+2348030000001', 2, 12000000),
    stay('s-bo', 'room-102', 'Bo Test', null, 0, null),
    stay('s-chi', 'room-201', 'Chi Test', '+2348030000003', 1, 12000000),
  ],
  payments: [],
  calls: 0,
  slow: 0,
}
let nextId = 1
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
  if (path === '/rest/v1/rpc/check_out') {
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

// ===== 2. As front desk ======================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const win = () => page.getByRole('dialog')
const list = () => page.locator('section[aria-label="Guests in house"] ul')
const row = (name) => list().getByRole('button', { name: new RegExp(name) })

// Home's card opens one guest straight away.
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: /Chi Test/ }).click()
await win().getByRole('heading', { name: 'Chi Test' }).waitFor()
check(page.url().includes('/in-house/?stay=s-chi'), 'a guest on Home opens their stay on In house')
await win().getByRole('button', { name: 'Close' }).click()
check(!page.url().includes('?stay'), 'closing the window tidies the address')
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: 'See all' }).first().click()
await page.getByRole('heading', { level: 1, name: 'In house' }).waitFor()
check(true, 'See all on Home opens In house')

// The list.
const listText = await list().innerText()
check(
  listText.indexOf('101') < listText.indexOf('102') &&
    listText.indexOf('102') < listText.indexOf('201'),
  'guests are in room order',
)
check(
  (await row('Ada Test').innerText()).includes('₦240,000 to pay') &&
    (await row('Bo Test').innerText()).includes('No price yet'),
  'each guest shows what they owe, or that there is no price',
)
check(
  (await row('Ada Test').innerText()).includes('Checkout day not set'),
  'a guest with no checkout day says so',
)
await shot('h1-in-house')

// Search by name, room and phone.
const search = page.getByLabel('Find a guest')
await search.fill('chi')
check((await list().getByRole('button').count()) === 1, 'search finds by name')
await search.fill('102')
check(
  (await row('Bo Test').count()) === 1 && (await list().getByRole('button').count()) === 1,
  'search finds by room',
)
await search.fill('0803 000 0001')
check(
  (await row('Ada Test').count()) === 1 && (await list().getByRole('button').count()) === 1,
  'search finds by phone',
)
await search.fill('nobody here')
check(await page.getByText('Nobody in house matches').isVisible(), 'a search with no match says so')
await search.fill('')

// Ada's stay.
await row('Ada Test').click()
const facts = await win().innerText()
check(
  facts.includes('+2348030000001') && facts.includes('101, Suite') && facts.includes('Not set yet'),
  'the window shows phone, room and type, and no due out yet',
)
check(facts.includes('2 nights so far at ₦120,000'), 'with no checkout day, the nights so far')
// Change the checkout to 3 nights.
await win().getByRole('button', { name: '3 nights' }).click()
await win()
  .getByText(/^Due out /)
  .waitFor()
check(db.stays[0].expected_checkout !== null, 'the checkout is changed with one tap')
await win().getByText('3 nights at ₦120,000').waitFor()
check((await win().innerText()).includes('₦360,000'), 'the bill follows the new checkout')

// Take a payment: nothing picked is refused; Cancel takes nothing.
await win().getByRole('button', { name: 'Take a payment' }).click()
check(
  (await win()
    .getByLabel(/Amount/)
    .inputValue()) === '360000',
  'the amount starts at what is still to pay',
)
await win().getByRole('button', { name: 'Record payment' }).click()
check(
  (await win().getByRole('alert').innerText()).includes('how it was paid'),
  'no method is refused',
)
await win()
  .getByLabel(/Amount/)
  .fill('')
await win().getByRole('button', { name: 'Cash' }).click()
await win().getByRole('button', { name: 'Record payment' }).click()
check((await win().getByRole('alert').innerText()).includes('how much'), 'no amount is refused')
await win().getByRole('button', { name: 'Cancel' }).click()
check(db.calls === 0, 'Cancel and refusals send nothing')

// A double tap takes one payment.
await win().getByRole('button', { name: 'Take a payment' }).click()
await win()
  .getByLabel(/Amount/)
  .fill('120,000')
await win().getByRole('button', { name: 'Transfer' }).click()
db.slow = 400
await win().getByRole('button', { name: 'Record payment' }).click()
// It asks first, in the middle; Cancel there takes nothing.
check(
  (await asking(page).innerText()).includes('Take ₦120,000 by transfer?'),
  'a payment asks "Take ₦120,000 by transfer?" first',
)
await shot('h1b-take-payment-ask')
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(db.calls === 0, 'Cancel on "Take it?" takes nothing')
await win().getByRole('button', { name: 'Record payment' }).click()
const pay = asking(page).getByRole('button', { name: 'Take it', exact: true })
await pay.click()
await pay.click({ force: true, timeout: 300 }).catch(() => {})
await win().getByText('₦120,000 by transfer recorded.').waitFor()
db.slow = 0
check(
  db.payments.length === 1 && db.calls === 1,
  `a double tap takes one payment (${db.calls} calls)`,
)
await win().getByText('₦240,000', { exact: true }).waitFor()
check(true, 'still to pay drops by the payment')

// The same amount again within 3 minutes is refused in plain words.
await win().getByRole('button', { name: 'Take a payment' }).click()
await win()
  .getByLabel(/Amount/)
  .fill('120000')
await win().getByRole('button', { name: 'Cash' }).click()
await win().getByRole('button', { name: 'Record payment' }).click()
await asking(page).getByRole('button', { name: 'Take it', exact: true }).click()
check(
  (await asking(page).getByRole('alert').innerText()).includes('recorded a moment ago'),
  'a repeat within 3 minutes is refused in plain words',
)
await asking(page).getByRole('button', { name: 'Cancel' }).click()
await win().getByRole('button', { name: 'Cancel' }).click()

// An extra: what it was for is needed, and it does not reduce the room.
await win().getByRole('button', { name: 'Take a payment' }).click()
await win().getByRole('button', { name: 'An extra' }).click()
check(
  (await win()
    .getByLabel(/Amount/)
    .inputValue()) === '',
  'an extra starts with no amount',
)
await win()
  .getByLabel(/Amount/)
  .fill('5000')
await win().getByRole('button', { name: 'POS' }).click()
await win().getByRole('button', { name: 'Record payment' }).click()
check(
  (await win().getByRole('alert').innerText()).includes('what the extra was for'),
  'an extra with no reason is refused',
)
await win().getByRole('button', { name: 'Laundry' }).click()
await win().getByRole('button', { name: 'Record payment' }).click()
check(
  (await asking(page).innerText()).includes('paid for Laundry'),
  'an extra asks first and names what it was for',
)
await asking(page).getByRole('button', { name: 'Take it', exact: true }).click()
await win().getByText('₦5,000 by POS recorded for Laundry.').waitFor()
await win().getByText('Extras paid').waitFor()
const bill = await win().innerText()
check(
  bill.includes('Extras paid') && bill.includes('₦125,000') && bill.includes('₦240,000'),
  'an extra is collected but does not reduce the room',
)
check(
  db.payments[1].purpose === 'extra' && db.payments[1].note === 'Laundry',
  'the extra is saved with what it was for',
)
await shot('h2-guest-window')
await win().getByRole('button', { name: 'Close' }).click()

// A refresh keeps it; the totals add up.
await page.reload()
await page.getByRole('heading', { level: 1, name: 'In house' }).waitFor()
await list().waitFor()
check(
  (await row('Ada Test').innerText()).includes('₦240,000 to pay'),
  'after a refresh, Ada still owes ₦240,000',
)
const top = await page.locator('section[aria-label="Guests in house"] > div').first().innerText()
check(
  top.includes('₦125,000') && top.includes('₦360,000'),
  `the totals add up (${top.replace(/\n/g, ' ')})`,
)

// A guest with no price says where to set it.
await row('Bo Test').click()
check(
  (await win().innerText()).includes('No price a night yet') &&
    (await win().innerText()).includes('Not given'),
  'no price says where it is set; no phone says so',
)
await win().getByRole('button', { name: 'Close' }).click()

// Check out from the guest's window: it warns about an unpaid room, Keep
// them in sends nothing, Check out takes them off the list.
await row('Chi Test').click()
await win().getByRole('button', { name: 'Check out', exact: true }).click()
const leaving = asking(page)
check(
  (await leaving.innerText()).includes('₦120,000 is still to pay'),
  'checking out a guest who owes says how much first',
)
await shot('h3-check-out-pin')
await leaving.getByRole('button', { name: 'Cancel' }).click()
check(!db.checkouts && !db.stays[2].checked_out_at, 'Cancel sends nothing')
check((await win().count()) === 1, 'Cancel leaves the guest window open')
await win().getByRole('button', { name: 'Check out', exact: true }).click()
await typePin(page, '1111')
await leaving.getByText('That PIN is not right').waitFor()
check(!db.checkouts, 'a wrong PIN checks nobody out')
await typePin(page)
await page.getByText('Chi Test is checked out. The room is free.').waitFor()
check(db.checkouts === 1 && !!db.stays[2].checked_out_at, 'Check out checks the guest out once')
// The list reloads after the message shows; give it up to 5 seconds.
await row('Chi Test')
  .first()
  .waitFor({ state: 'detached', timeout: 5000 })
  .catch(() => {})
check(
  (await win().count()) === 0 && (await row('Chi Test').count()) === 0,
  'the window shuts and Chi leaves the list',
)
db.stays[2].checked_out_at = null
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 3. Widths =============================================================
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/in-house/`)
  await list().waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  await row('Ada Test').click()
  const box = await win().boundingBox()
  check(box && box.x >= 0 && box.x + box.width <= width, `the window fits at ${width}`)
  if (width === 1280) await shot('h3-desktop')
  await page.keyboard.press('Escape')
}

await browser.close()
site.close()
finish('in-house')
