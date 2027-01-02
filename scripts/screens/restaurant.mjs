// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/restaurant.mjs: use the staff app as a made up restaurant, The
 * Saffron Table, with two screens and a short menu.
 *
 * Checks: the menu shows Home, Menu, Screens and Details and nothing a
 * hotel has; Check-Ins and the Gold List send a restaurant Home; Home's
 * buttons and numbers are about the menu and the screens; the Menu lists
 * sections in meal order with prices, adds a dish (and says what is wrong
 * with a bad price or no section), marks one sold out, takes one off and
 * puts it back; Screens adds one named screen with an area; Details sets
 * the thank-you timing and refuses a number out of range; a restaurant has
 * one menu, with no department tabs; nothing is wider than the screen from 320 to 1920.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/restaurant.mjs [folder for shots]
 */
import {
  asking,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
  SUPA,
  USER,
  HOME_HEADING,
  choose,
  chosen,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. The restaurant, and a stand-in Supabase for it =====================
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const VENUE = {
  id: id(900),
  name: 'The Saffron Table',
  kind: 'restaurant',
  timezone: 'Africa/Lagos',
  wifi_name: 'Saffron-Guest',
  wifi_password: null,
  breakfast_from: null,
  breakfast_to: null,
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const dish = (n, section, name, price, extra = {}) => ({
  id: id(n),
  venue_id: VENUE.id,
  section,
  name,
  price_minor: price,
  note: null,
  sold_out: false,
  sort_order: n,
  archived_at: null,
  ...extra,
})
const db = {
  rooms: [
    {
      id: id(1),
      venue_id: VENUE.id,
      number: 'Main hall',
      floor: 'Ground floor',
      name: null,
      archived_at: null,
    },
    {
      id: id(2),
      venue_id: VENUE.id,
      number: 'Bar',
      floor: 'Ground floor',
      name: null,
      archived_at: null,
    },
  ],
  dishes: [
    dish(10, 'Drinks', 'Chapman', 250000),
    dish(11, 'Mains', 'Jollof rice and chicken', 450000, { note: 'Smoky party jollof' }),
    dish(12, 'Starters', 'Peppered snail', 600000, { sold_out: true }),
    dish(13, 'Mains', 'Egusi and pounded yam', 520050),
  ],
  tvs: [
    {
      tv_id: 'tv-1',
      name: null,
      room_id: id(1),
      paired_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
    },
  ],
  sent: [],
}
let next = 100
const eq = (url, key) => url.searchParams.get(key)?.replace(/^eq\./, '')

async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const path = url.pathname
  const body = req.postData() ? JSON.parse(req.postData()) : null
  const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
  if (body) db.sent.push({ method: req.method(), path, body })
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: 'admin', venue: VENUE }])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, db.tvs)
  if (path === '/rest/v1/venues' && req.method() === 'PATCH') {
    Object.assign(VENUE, body)
    return json(route, single ? VENUE : [VENUE])
  }
  if (path === '/rest/v1/rooms' && req.method() === 'GET') return json(route, db.rooms)
  if (path === '/rest/v1/rooms' && req.method() === 'POST') {
    const made = body.map((r) => ({ id: id(next++), name: null, archived_at: null, ...r }))
    db.rooms.push(...made)
    return json(route, made)
  }
  if (path === '/rest/v1/dishes' && req.method() === 'GET') return json(route, db.dishes)
  if (path === '/rest/v1/dishes' && req.method() === 'POST') {
    const made = dish(next++, body.section, body.name, body.price_minor, body)
    db.dishes.push(made)
    return json(route, single ? made : [made])
  }
  if (path === '/rest/v1/dishes' && req.method() === 'PATCH') {
    const one = db.dishes.find((d) => d.id === eq(url, 'id'))
    Object.assign(one, body)
    return json(route, single ? one : [one])
  }
  if (path === '/rest/v1/stays' || path === '/rest/v1/guests') return json(route, [])
  if (path === '/rest/v1/venue_photos') return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name, full = true) =>
  page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full })
const last = (path, method) =>
  [...db.sent].reverse().find((s) => s.path === path && s.method === method)

// ===== 2. The menu of screens, and the screens a restaurant has not got =====
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
const places = await page
  .getByRole('navigation', { name: 'Screens' })
  .first()
  .getByRole('link')
  .allInnerTexts()
check(
  places.map((p) => p.trim()).join(',') === 'Home,Private Opinions,Menu,Admin',
  `a restaurant's bar has 4: Home, Private Opinions, Menu, Admin (${places.join(',')})`,
)
for (const away of ['/check-ins/', '/gold-list/']) {
  await page.goto(`${site.base}${away}`)
  await page.waitForURL('**/home/')
  check(true, `${away} sends a restaurant Home`)
}

// ===== 3. Home ===============================================================
await page.getByText('1 of 2 screens paired').waitFor()
check(true, 'the banner says 1 of 2 screens paired')
const value = (label) =>
  page
    .locator('section[aria-label="Today"] a', { hasText: label })
    .locator('span')
    .first()
    .innerText()
check((await value('Dishes')) === '4', 'Dishes on the menu: 4')
check((await value('Sold out')) === '1', 'Sold out now: 1')
check((await value('TVs paired')) === '1', 'Screens paired: 1')
const main = await page.locator('main').innerText()
check(
  !/check a guest|gold list|in house/i.test(main),
  'Home says nothing about check ins or the Gold List',
)
await shot('r1-home-phone')
// The big buttons keep their colours: they lost them all once, when the styles
// moved to a file of their own, and every word check still passed (2026-12-26).
const colours = await page
  .getByRole('navigation', { name: 'Quick actions' })
  .getByRole('link')
  .evaluateAll((els) => els.map((e) => getComputedStyle(e).backgroundImage))
check(
  colours.length === 4 &&
    new Set(colours).size === 4 &&
    colours.every((c) => c.includes('linear-gradient')),
  'the four big buttons each have their own colour',
)
for (const [label, where] of [
  ['The menu', '/menu/'],
  ['Pair a screen', '/tvs/'],
  ['Thank-you timing', '/details/'],
  ['Ordering website', '/services/'],
]) {
  await page.goto(`${site.base}/home/`)
  await page
    .getByRole('navigation', { name: 'Quick actions' })
    .getByRole('link', { name: label })
    .click()
  await page.waitForURL(`**${where}`)
  check(true, `${label} opens ${where}`)
}

// ===== 4. Menu ===============================================================
await page.goto(`${site.base}/menu/`)
await page.getByRole('heading', { level: 1, name: 'Menu' }).waitFor()
const menu = page.locator('section[aria-label="Your menu"]')
await menu.getByText('Jollof rice and chicken').waitFor()
// The section words are drawn in capitals, so compare without case.
const sections = (await menu.locator('p').allInnerTexts()).map((t) => t.toLowerCase())
const order = sections.filter((t) => ['starters', 'mains', 'drinks'].includes(t))
check(order.join(',') === 'starters,mains,drinks', `sections in meal order (${order.join(',')})`)
check((await menu.innerText()).includes('₦4,500'), 'a price shows as ₦4,500')
check((await menu.innerText()).includes('₦5,200.50'), 'kobo show: ₦5,200.50')
check(
  (await menu.getByText('Sold out', { exact: true }).count()) === 1,
  'the sold out dish is marked',
)
await shot('r2-menu-phone')

// A bad price, then no section, then a good dish in a new section.
const add = page.locator('form', { has: page.getByRole('heading', { name: 'Add a dish' }) })
await add.getByLabel('Dish').fill('Zobo')
await add.getByLabel(/Price/).fill('four thousand')
await add.getByRole('button', { name: 'Add the dish' }).click()
check(
  (await add.getByRole('alert').innerText()).includes('as a number'),
  'a price in words is refused, in plain words',
)
await add.getByLabel('Section', { exact: true }).selectOption({ label: 'Other' })
await add.getByLabel(/Price/).fill('1,500')
await add.getByRole('button', { name: 'Add the dish' }).click()
check(
  (await add.getByRole('alert').innerText()).includes('pick a section'),
  'Other with no section typed is refused',
)
await add.getByLabel('Section name').fill('  Cocktails ')
await add.getByRole('button', { name: 'Add the dish' }).click()
await add.getByRole('status').waitFor()
const sentDish = last('/rest/v1/dishes', 'POST')?.body
check(
  sentDish?.section === 'Cocktails' &&
    sentDish?.price_minor === 150000 &&
    sentDish?.name === 'Zobo',
  `the new dish is sent tidy, with the price in kobo (${JSON.stringify(sentDish)})`,
)
await menu.getByText('Zobo').waitFor()
check(true, 'the new dish shows under its section at once')
check(
  (await add.getByLabel('Section', { exact: true }).innerText()).includes('Cocktails'),
  'the new section joins the list',
)

// Sold out, from the dish's window.
await menu.getByRole('button', { name: /Chapman/ }).click()
const win = page.getByRole('dialog')
await win.getByRole('button', { name: 'Mark sold out for now' }).click()
await win.waitFor({ state: 'detached' })
check(last('/rest/v1/dishes', 'PATCH')?.body.sold_out === true, 'Mark sold out saves sold_out')
check(
  (await menu.getByText('Sold out', { exact: true }).count()) === 2,
  'Chapman now shows Sold out',
)

// Change a price, with a bad one first.
await menu.getByRole('button', { name: /Jollof/ }).click()
check(
  (await win.getByLabel(/Price/).inputValue()) === '4500',
  'the window opens with the price as typed',
)
await win.getByLabel(/Price/).fill('45.555')
await win.getByRole('button', { name: 'Save' }).click()
check((await win.getByRole('alert').count()) === 1, 'three places after the point is refused')
await win.getByLabel(/Price/).fill('4800')
await shot('r3-dish-window', false)
await win.getByRole('button', { name: 'Save' }).click()
await win.waitFor({ state: 'detached' })
check(last('/rest/v1/dishes', 'PATCH')?.body.price_minor === 480000, 'the new price is saved')
check((await menu.innerText()).includes('₦4,800'), 'and shows at once')

// Take one off, cancel first, then do it, then put it back.
await menu.getByRole('button', { name: /Egusi/ }).click()
await win.getByRole('button', { name: 'Take off the menu' }).click()
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(
  await win.getByRole('button', { name: 'Take off the menu' }).isVisible(),
  'Cancel goes back without saving',
)
await win.getByRole('button', { name: 'Take off the menu' }).click()
await asking(page).getByRole('button', { name: 'Take it off' }).click()
await win.waitFor({ state: 'detached' })
check(!!last('/rest/v1/dishes', 'PATCH')?.body.archived_at, 'Take it off archives the dish')
check(!(await menu.innerText()).includes('Egusi'), 'it leaves the menu')
await page.getByRole('button', { name: 'See dishes taken off (1)' }).click()
await menu.getByRole('button', { name: /Egusi/ }).click()
await win.getByRole('button', { name: 'Put it back on the menu' }).click()
await win.waitFor({ state: 'detached' })
check(last('/rest/v1/dishes', 'PATCH')?.body.archived_at === null, 'Put it back clears archived')
await page.getByRole('button', { name: 'Back to your menu' }).click()
await menu.getByText('Egusi and pounded yam').waitFor()
check(true, 'it is back on the menu')
await page.reload()
await menu.getByText('Zobo').waitFor()
check((await menu.innerText()).includes('₦4,800'), 'after a refresh the changes are still there')

// ===== 5. Screens ============================================================
await page.goto(`${site.base}/rooms/`)
await page.getByRole('heading', { level: 1, name: 'Screens' }).waitFor()
await page.getByText('Add screens').first().waitFor()
check(
  (await page.getByRole('radiogroup').count()) === 0,
  'no run of numbers for a restaurant: one screen at a time',
)
check(
  (await page.getByText('Ground floor', { exact: true }).count()) >= 1,
  'screens are grouped by area',
)
await page.getByLabel('Where the screen is').fill('Terrace bar')
await choose(page, 'Another area')
await page.getByLabel('Area', { exact: true }).fill('Outside')
await page.getByRole('button', { name: 'Add the screen' }).click()
await page.getByText('Terrace bar added.').waitFor()
const sentRoom = last('/rest/v1/rooms', 'POST')?.body?.[0]
check(
  sentRoom?.number === 'Terrace bar' && sentRoom?.floor === 'Outside',
  `the screen is saved with its area (${JSON.stringify(sentRoom)})`,
)
await page.getByRole('button', { name: /Main hall/ }).click()
check(
  (await page
    .getByRole('dialog')
    .getByLabel(/name guests see/)
    .count()) === 0,
  "a screen's window asks no hotel questions",
)
await page.keyboard.press('Escape')
await shot('r4-screens-phone')

// ===== 6. Details: the thank-you timing ======================================
await page.goto(`${site.base}/details/`)
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
check(
  (await page.getByText('Breakfast starts').count()) === 0,
  'no breakfast or checkout for a restaurant',
)
check(
  (await chosen(page, 'Thank-you with the QR code on your screens')) === 'Every hour',
  'Every hour is picked by default',
)
await choose(page, 'Other')
await page.getByLabel('Other, in minutes').fill('10')
await page.getByRole('button', { name: 'Save', exact: true }).click()
check(
  (await page.locator('main').getByRole('alert').innerText()).includes('15 minutes'),
  '10 minutes is refused, in plain words',
)
await choose(page, 'Every 2 hours')
await page.getByRole('button', { name: 'Save', exact: true }).click()
await page.getByText('Saved.').waitFor()
const sentVenue = last('/rest/v1/venues', 'PATCH')?.body
check(
  sentVenue?.thank_you_minutes === 120 && !('breakfast_from' in sentVenue),
  `Every 2 hours saves 120 and nothing a hotel sets (${JSON.stringify(sentVenue)})`,
)
await page.reload()
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
check(
  (await chosen(page, 'Thank-you with the QR code on your screens')) === 'Every 2 hours',
  'after a refresh, Every 2 hours is still picked',
)
await shot('r5-details-phone')

// ===== 7. Widths =============================================================
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  for (const where of ['/home/', '/menu/', '/details/']) {
    await page.goto(`${site.base}${where}`)
    await page.locator('h1').waitFor()
    await page.waitForTimeout(150)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth)
    check(wide <= width, `${where} no sideways scroll at ${width} (${wide})`)
  }
  await page.goto(`${site.base}/menu/`)
  await page.getByRole('button', { name: /Jollof/ }).click()
  const box = await page.getByRole('dialog').boundingBox()
  check(box && box.x >= 0 && box.x + box.width <= width, `the dish window fits at ${width}`)
  if (width === 1280) await shot('r6-menu-desktop', false)
  await page.keyboard.press('Escape')
}

// ===== 8. A restaurant has one menu ==========================================
// A hotel has a menu for each department (scripts/screens/hotel-menu.mjs).
await page.goto(`${site.base}/menu/`)
await page.getByRole('heading', { name: /^Your menu/ }).waitFor()
check(
  (await page.getByRole('tablist', { name: 'Menus' }).count()) === 0,
  'a restaurant has one menu, with no department tabs',
)

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('restaurant')
