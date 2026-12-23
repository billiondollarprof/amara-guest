// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/removed.mjs: remove a payment and put things back from Removed,
 * in a real browser, with a stand-in Supabase that archives the way
 * remove_payment and restore_payment do.
 *
 * Checks: as the owner, Details shows the way to Removed; a payment's
 * Remove asks first, Keep it sends nothing, Remove payment takes it off
 * the bill; Removed lists the payment, a removed room and a removed type;
 * Put back returns each, and the bill follows; a room whose number is now
 * used again is refused in plain words; a refresh keeps it. As front desk:
 * no Remove on payments, no way to Removed, and the page says who can.
 * Days left show on each; anything removed over 30 days ago is not listed.
 * Widths 320 to 1920.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/removed.mjs [folder for screenshots]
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
const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString()
const db = {
  role: 'admin',
  types: [
    { id: 't-suite', name: 'Suite', price_minor: 12000000, sort_order: 0, archived_at: null },
    { id: 't-old', name: 'Garden', price_minor: 5000000, sort_order: 1, archived_at: ago(3) },
  ],
  rooms: [
    {
      id: 'room-101',
      number: '101',
      floor: '1',
      name: null,
      room_type_id: 't-suite',
      archived_at: null,
    },
    {
      id: 'room-301',
      number: '301',
      floor: '3',
      name: null,
      room_type_id: null,
      archived_at: ago(2),
    },
    {
      id: 'room-old',
      number: '101',
      floor: '1',
      name: 'Old 101',
      room_type_id: null,
      archived_at: ago(5),
    },
    {
      id: 'room-ancient',
      number: '999',
      floor: '9',
      name: null,
      room_type_id: null,
      archived_at: ago(40),
    },
  ],
  stays: [
    {
      id: 's-ada',
      room_id: 'room-101',
      visit_number: 1,
      checked_in_at: ago(2),
      expected_checkout: null,
      night_price_minor: 12000000,
      checked_out_at: null,
      guest: { name: 'Ada Test', phone: '+2348030000001', gold_since: null },
    },
  ],
  payments: [
    {
      id: 'p-1',
      stay_id: 's-ada',
      amount_minor: 12000000,
      method: 'cash',
      purpose: 'room',
      note: null,
      taken_at: ago(1),
      archived_at: null,
    },
  ],
  // A dinner taken off a past guest's bill 2 days ago.
  charges: [
    {
      id: 'c-1',
      stay_id: 's-old',
      what: 'Dinner',
      area: 'kitchen',
      amount_minor: 1500000,
      added_at: ago(3),
      archived_at: ago(2),
    },
  ],
  calls: [],
}
const eq = (url, key) => (url.searchParams.get(key) ?? '').replace(/^eq\./, '')

async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const body = req.postDataJSON?.() ?? null
  const path = url.pathname
  const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
  const admin = db.role !== 'front_desk'
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: db.role, venue: VENUE }])
  if (path === '/rest/v1/guests') return json(route, [])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, [])
  if (path === '/rest/v1/rooms' && req.method() === 'PATCH') {
    db.calls.push(`rooms ${eq(url, 'id')}`)
    const r = db.rooms.find((x) => x.id === eq(url, 'id'))
    const clash = db.rooms.some((x) => x !== r && !x.archived_at && x.number === r.number)
    if (body.archived_at === null && clash)
      return json(route, { code: '23505', message: 'duplicate key' }, 409)
    Object.assign(r, body)
    return json(route, single ? r : [r])
  }
  if (path === '/rest/v1/rooms') return json(route, db.rooms)
  if (path === '/rest/v1/room_types' && req.method() === 'PATCH') {
    db.calls.push(`types ${eq(url, 'id')}`)
    const t = db.types.find((x) => x.id === eq(url, 'id'))
    Object.assign(t, body)
    return json(route, single ? t : [t])
  }
  if (path === '/rest/v1/room_types') return json(route, db.types)
  if (path === '/rest/v1/stays') {
    const ids = url.searchParams.get('id')
    if (ids)
      return json(
        route,
        db.stays.map((s) => ({ id: s.id, room_id: s.room_id, guest: s.guest })),
      )
    return json(
      route,
      db.stays.filter((s) => !s.checked_out_at),
    )
  }
  if (path === '/rest/v1/payments') {
    const removed = (url.searchParams.get('archived_at') ?? '').startsWith('not.')
    return json(
      route,
      db.payments.filter((p) => (removed ? p.archived_at : !p.archived_at)),
    )
  }
  if (path === '/rest/v1/rpc/remove_payment' || path === '/rest/v1/rpc/restore_payment') {
    db.calls.push(path.split('/').pop())
    if (!admin) return json(route, { code: '42501', message: 'not allowed' }, 403)
    const removing = path.endsWith('remove_payment')
    if (removing && pinWord(body)) return json(route, pinWord(body))
    const p = db.payments.find((x) => x.id === body.p_payment_id)
    p.archived_at = removing ? new Date().toISOString() : null
    return json(route, removing ? 'done' : null)
  }
  if (path === '/rest/v1/stay_charges') {
    const removed = (url.searchParams.get('archived_at') ?? '').startsWith('not.')
    return json(
      route,
      db.charges.filter((c) => (removed ? c.archived_at : !c.archived_at)),
    )
  }
  if (path === '/rest/v1/rpc/restore_charge') {
    db.calls.push('restore_charge')
    if (!admin) return json(route, { code: '42501', message: 'not allowed' }, 403)
    db.charges.find((x) => x.id === body.p_charge_id).archived_at = null
    return json(route, null)
  }
  if (path === '/rest/v1/venue_photos') return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

// ===== 2. As the owner =======================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const win = () => page.getByRole('dialog')
const removedList = () => page.locator('section[aria-label="Removed"]')
const adaRow = () =>
  page.locator('section[aria-label="Guests in house"] ul').getByRole('button', { name: /Ada Test/ })

// Details shows the way to Removed.
await page.goto(`${site.base}/details/`)
await page.getByRole('link', { name: 'Open Removed' }).click()
await page.getByRole('tabpanel', { name: 'Removed' }).waitFor()
check(page.url().endsWith('/admin/?tab=removed'), 'Details opens Removed for the owner')
let text = await removedList().innerText()
check(
  text.includes('Removed (4)') && text.includes('301') && text.includes('Garden'),
  'Removed lists the removed room and the removed type',
)
check(
  text.includes('Goes for good in 25 days') && !text.includes('999'),
  'each shows the days left, and anything over 30 days is gone from the list',
)
check(!/payments/i.test(text), 'no payments heading while none is removed')

// Remove a payment: it asks first, in the middle, with the PIN; Cancel and
// a wrong PIN send nothing.
await page.goto(`${site.base}/in-house/`)
await adaRow().click()
check((await win().innerText()).includes('₦120,000'), 'Ada has paid ₦120,000')
await win().getByRole('button', { name: 'Remove the payment of ₦120,000' }).click()
const ask = asking(page)
check(await ask.isVisible(), 'Remove asks before it takes anything off')
check((await ask.innerText()).includes('Take ₦120,000 off the bill?'), 'it says how much comes off')
await ask.getByRole('button', { name: 'Cancel' }).click()
check(db.calls.length === 0 && !db.payments[0].archived_at, 'Cancel sends nothing')
await win().getByRole('button', { name: 'Remove the payment of ₦120,000' }).click()
await typePin(page, '1111')
await ask.getByText('That PIN is not right').waitFor()
check(!db.payments[0].archived_at, 'a wrong PIN takes nothing off')
await typePin(page)
await win().getByText('₦120,000 taken off the bill. It is under Removed').waitFor()
check(!!db.payments[0].archived_at, 'Remove payment takes it off')
await win().locator('dd[class*=owes]', { hasText: '₦240,000' }).waitFor()
check(true, 'what Ada owes goes back up to ₦240,000')
await shot('r1-payment-removed')
await page.keyboard.press('Escape')

// Removed lists it; Put back returns it, and the bill follows.
await page.goto(`${site.base}/removed/`)
await removedList().getByText('₦120,000 from Ada Test').waitFor()
text = await removedList().innerText()
check(
  /payments/i.test(text) && text.includes('101 · Room'),
  'the payment shows whose and which room',
)
await shot('r2-removed')
await removedList().getByRole('button', { name: 'Put back ₦120,000 from Ada Test' }).click()
await page.getByText('₦120,000 from Ada Test is back.').waitFor()
check(!db.payments[0].archived_at, 'Put back returns the payment')
// The list reloads after the message shows; give it up to 5 seconds.
await removedList()
  .getByRole('listitem')
  .filter({ hasText: 'Ada Test' })
  .first()
  .waitFor({ state: 'detached', timeout: 5000 })
  .catch(() => {})
check(
  (await removedList().getByRole('listitem').filter({ hasText: 'Ada Test' }).count()) === 0,
  'and it leaves the list',
)

// A charge taken off a bill comes back the same way.
check(
  (await removedList().innerText()).includes('Dinner, ₦15,000'),
  'a charge taken off a bill is listed under On guests’ bills',
)
await removedList().getByRole('button', { name: 'Put back Dinner, ₦15,000' }).click()
await page.getByText('Dinner, ₦15,000 is back.').waitFor()
check(!db.charges[0].archived_at, 'Put back returns the charge to the bill')

// A room whose number is used again is refused in plain words.
await removedList().getByRole('button', { name: 'Put back 101' }).click()
const clash = await removedList().getByRole('alert').innerText()
check(
  clash.includes('That number is already in use here'),
  `a room whose number is taken again cannot come back, and says why (${clash})`,
)
check(!!db.rooms[2].archived_at, 'and it stays removed')

// A room and a type come back; a refresh keeps it.
await removedList().getByRole('button', { name: 'Put back 301' }).click()
await page.getByText('301 is back.').waitFor()
await removedList().getByRole('button', { name: 'Put back Garden' }).click()
await page.getByText('Garden is back.').waitFor()
await page.reload()
await removedList().waitFor()
text = await removedList().innerText()
check(
  !text.includes('301') && !text.includes('Garden') && text.includes('Removed (1)'),
  'after a refresh, what was put back stays back',
)
await page.goto(`${site.base}/in-house/`)
check((await adaRow().innerText()).includes('₦120,000 to pay'), 'In house counts the payment again')
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 3. As front desk ======================================================
db.role = 'front_desk'
await page.goto(`${site.base}/in-house/`)
await adaRow().click()
check(
  (await win()
    .getByRole('button', { name: /^Remove the payment/ })
    .count()) === 0,
  'front desk has no Remove on a payment',
)
await page.keyboard.press('Escape')
await page.goto(`${site.base}/details/`)
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
check(
  (await page.getByRole('link', { name: 'Open Removed' }).count()) === 0,
  'front desk has no way to Removed',
)
await page.goto(`${site.base}/removed/`)
await page.waitForURL(/\/home\/$/)
check(true, 'front desk typing the address to Removed is sent Home')
check(
  (await page.getByRole('button', { name: /^Put back/ }).count()) === 0,
  'front desk is sent Home and sees no Put back',
)
db.role = 'admin'

// ===== 4. Widths =============================================================
db.payments[0].archived_at = ago(0)
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/removed/`)
  await removedList().getByText('Ada Test').waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  if (width === 1280) await shot('r3-desktop')
}

await browser.close()
site.close()
finish('removed')
