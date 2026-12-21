// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/history.mjs: History, the money taken (OPEN 52, item 2b), in a
 * real browser, with a stand-in Supabase that answers public.takings the
 * way the database does (front desk only ever gets their own).
 *
 * Checks: front desk opens History from the menu on "This shift", sees
 * their own total, cash, POS, transfer and card, the cash to count, room
 * and extras, and each payment; they have no "Taken by" and no week or
 * month. The owner sees everybody, picks one person, picks This week,
 * and chooses dates (an end before the start asks again). The kitchen has
 * no History and is sent Home from the address. A long name is cut with an
 * ellipsis and no amount wraps, 320 to 1920 (OPEN 60).
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/history.mjs [folder for screenshots]
 */
import {
  SUPA,
  USER,
  check,
  chromium,
  finish,
  fromMenu,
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
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const DESK2 = '00000000-0000-0000-0000-0000000000d2'
const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString()
const PAID = [
  {
    id: 'p1',
    at: ago(1),
    room: '101',
    guest: 'Ada Test',
    method: 'cash',
    purpose: 'room',
    amount: 4500000,
    who: USER.id,
    taken_by: 'Me Desk',
  },
  {
    id: 'p2',
    at: ago(2),
    room: '102',
    guest: 'Chidinma Oluwaseyifunmi-Adebayo Okonkwo-Nwachukwu',
    method: 'pos',
    purpose: 'extra',
    amount: 12345600,
    who: USER.id,
    taken_by: 'Me Desk',
  },
  {
    id: 'p3',
    at: ago(3),
    room: '201',
    guest: 'Obi Test',
    method: 'transfer',
    purpose: 'room',
    amount: 6500000,
    who: DESK2,
    taken_by: 'Second Desk',
  },
  {
    id: 'p4',
    at: ago(20),
    room: '103',
    guest: 'Old Test',
    method: 'card',
    purpose: 'room',
    amount: 2000000,
    who: USER.id,
    taken_by: 'Me Desk',
  },
]
const db = { role: 'front_desk', asked: [] }

function takings(body) {
  const admin = db.role !== 'front_desk'
  const only = admin ? body.p_staff : USER.id
  const from = new Date(body.p_from).getTime()
  const to = new Date(body.p_to).getTime()
  const paid = PAID.filter((p) => {
    const at = new Date(p.at).getTime()
    return at >= from && at < to && (!only || p.who === only)
  })
  const group = (key) =>
    Object.values(
      paid.reduce((all, p) => {
        all[p[key]] ??= { key: p[key], count: 0, amount: 0 }
        all[p[key]].count++
        all[p[key]].amount += p.amount
        return all
      }, {}),
    )
  return {
    total: paid.reduce((s, p) => s + p.amount, 0),
    count: paid.length,
    by_method: group('method'),
    by_purpose: group('purpose'),
    payments: paid.map(({ who, ...p }) => p),
  }
}

async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postDataJSON?.() ?? null
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: db.role, venue: VENUE }])
  if (path === '/rest/v1/rpc/my_shift_start') return json(route, ago(5))
  if (path === '/rest/v1/rpc/takings') {
    db.asked.push(body)
    if (db.role === 'kitchen') return json(route, { code: '42501', message: 'no' }, 403)
    return json(route, takings(body))
  }
  if (path === '/rest/v1/rpc/takings_people') {
    if (db.role === 'front_desk') return json(route, { code: '42501', message: 'no' }, 403)
    return json(route, [
      { user_id: USER.id, full_name: 'Me Desk' },
      { user_id: DESK2, full_name: 'Second Desk' },
    ])
  }
  if (path.startsWith('/rest/v1/')) return json(route, [])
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
const panel = () => page.locator('section[aria-label="History"]')

await page.goto(`${site.base}/home/`)
await fromMenu(page, 'History')
await page.getByRole('heading', { level: 1, name: 'History' }).waitFor()
check(page.url().endsWith('/history/'), 'front desk opens History from the menu')
await panel().getByText('₦168,456').first().waitFor()
let text = await panel().innerText()
check(
  text.includes('Money I took') && text.includes('Since you signed in'),
  'it opens on this shift, their own',
)
check(
  text.includes('₦168,456') && text.includes('2 payments'),
  'the total is their own two payments this shift',
)
check(
  !text.includes('Obi Test') && !text.includes('Old Test'),
  'not somebody else’s money, not the shift before',
)
check(text.includes('Count the cash in hand: it should be ₦45,000.'), 'it says the cash to count')
check(text.includes('The bill') && text.includes('Extras on the spot'), 'room and extras are split')
check(
  (await panel().getByRole('button', { name: 'This week' }).count()) === 0 &&
    (await page.getByLabel('Taken by').count()) === 0,
  'front desk has no week, month or Taken by',
)
check(
  db.asked.every((a) => a.p_staff === null),
  'front desk never asks for somebody else',
)
await panel().getByRole('button', { name: 'Last 24 hours' }).click()
await panel()
  .getByText('3 payments')
  .waitFor()
  .catch(() => {})
check(
  (await panel().innerText()).includes('₦188,456'),
  'Last 24 hours adds the card payment from earlier',
)
await shot('hi1-desk-390')

// ===== 3. As the owner =======================================================
db.role = 'admin'
await page.goto(`${site.base}/history/`)
await panel().getByText('Taken by everybody').waitFor()
// Last 24 hours, so the check does not hang on the time of day it runs.
await panel().getByRole('button', { name: 'Last 24 hours' }).click()
await panel().getByText('4 payments').waitFor()
text = await panel().innerText()
check(
  text.includes('₦253,456') && text.includes('Second Desk'),
  'the owner sees everybody, and who took each',
)
await page.getByLabel('Taken by').selectOption({ label: 'Second Desk' })
await panel().getByText('Taken by Second Desk').waitFor()
await panel().getByText('1 payment', { exact: true }).first().waitFor()
check((await panel().innerText()).includes('₦65,000'), 'one person’s takings')
await page.getByLabel('Taken by').selectOption({ label: 'Everybody' })
await panel().getByRole('button', { name: 'Choose dates' }).click()
check(
  (await panel().innerText()).includes('Choose a start and an end.'),
  'Choose dates asks for both',
)
await page.getByRole('textbox', { name: 'From' }).fill('2026-01-02T10:00')
await page.getByRole('textbox', { name: 'To' }).fill('2026-01-01T10:00')
check(
  (await panel().innerText()).includes('Choose a start and an end.'),
  'an end before the start asks again',
)
await panel().getByRole('button', { name: 'This week' }).click()
await panel().getByText('Taken by everybody').waitFor()
await shot('hi2-owner-390')
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 4. As the kitchen =====================================================
db.role = 'kitchen'
await page.goto(`${site.base}/home/`)
await page.getByRole('button', { name: 'Menu', exact: true }).click()
check(
  (await page
    .getByRole('menu', { name: 'Menu' })
    .getByRole('menuitem', { name: 'History' })
    .count()) === 0,
  'the kitchen has no History in the menu',
)
await page.keyboard.press('Escape')
await page.goto(`${site.base}/history/`)
await page.waitForURL(/\/home\/$/)
check(true, 'the kitchen is sent Home from the address')
db.role = 'front_desk'

// ===== 5. Widths: nothing wraps, nothing scrolls sideways ====================
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/history/`)
  await panel().getByText('₦123,456').first().waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  const tall = await page.evaluate(() =>
    [
      ...document.querySelectorAll(
        'section[aria-label="History"] b, section[aria-label="History"] dd',
      ),
    ]
      .filter((el) => /₦/.test(el.textContent))
      .map((el) => {
        const line =
          parseFloat(getComputedStyle(el).lineHeight) ||
          parseFloat(getComputedStyle(el).fontSize) * 1.5
        return el.getBoundingClientRect().height > line * 1.5 ? el.textContent : null
      })
      .filter(Boolean),
  )
  check(tall.length === 0, `no amount takes 2 lines at ${width} (${tall.join(', ')})`)
  if (width === 320) await shot('hi3-desk-320')
  if (width === 1280) await shot('hi4-desk-1280')
}

await browser.close()
site.close()
finish('history')
