// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/home.mjs: use Home and the frame around every staff screen, as an
 * owner and as front desk, with made up guests.
 *
 * Checks: the greeting and how full the venue is, the four big buttons
 * each land on the right screen, the four numbers match the data, In house
 * now and the Gold List show the right guests and no phone numbers,
 * Getting ready shows until the venue is set up, the menu reaches every
 * screen without a reload, front desk sees See rooms in place of Pair a TV,
 * and nothing is wider than the screen from 320 to 1920.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/home.mjs [folder for screenshots]
 */
import { check, chromium, finish, serve, shotsFolder, signedIn, SUPA } from './lib.mjs'
import { ago, gold, newHotel, rooms, stays } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const db = newHotel()
const supabase = db.answer

// ===== 1. As the owner =======================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name, full = true) =>
  page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full })

await page.goto(`${site.base}/home/`)
await page
  .getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)\.$/ })
  .waitFor()
check(true, 'Home greets by the time of day')
await page.getByText('3 of 8 rooms in use today').waitFor()
check(true, 'the banner says 3 of 8 rooms in use')

const value = (label) =>
  page
    .locator('section[aria-label="Today"] a', { hasText: label })
    .locator('span')
    .nth(1)
    .innerText()
check((await value('Guests in house')) === '3', 'Guests in house: 3')
check((await value('Rooms free')) === '5', 'Rooms free: 5')
check((await value('On the Gold List')) === '2', 'On the Gold List: 2')
check((await value('TVs paired')) === '1', 'TVs paired: 1')

const inHouse = await page.locator('section[aria-labelledby="in-house"] li').allInnerTexts()
check(
  inHouse.length === 3 && inHouse[0].startsWith('101') && inHouse[2].startsWith('201'),
  `In house now, in room order (${inHouse.map((t) => t.split('\n')[0]).join(',')})`,
)
check(
  inHouse[0].toLowerCase().includes('gold list') && inHouse[1].includes('First visit'),
  'each guest shows their visit or Gold List',
)
check(!(await page.locator('main').innerText()).includes('+234'), 'no phone number on Home')
check(
  (await page.locator('section[aria-labelledby="gold"] li').count()) === 2,
  'the Gold List card shows 2',
)
check(
  !(await page.getByRole('heading', { name: 'Getting ready' }).isVisible()),
  'Getting ready is gone once rooms, a TV and a guest exist',
)
await shot('h1-home-phone')

// Each big button lands where it says.
for (const [label, where] of [
  ['Check a guest in', '/check-ins/'],
  ['Guests in house', '/in-house/'],
  ['Pair a TV', '/rooms/'],
]) {
  await page.goto(`${site.base}/home/`)
  await page
    .getByRole('navigation', { name: 'Quick actions' })
    .getByRole('link', { name: label })
    .click()
  await page.waitForURL(`**${where}`)
  check(true, `${label} opens ${where}`)
}
await page.goto(`${site.base}/home/`)
await page
  .getByRole('navigation', { name: 'Quick actions' })
  .getByRole('link', { name: 'Gold List' })
  .click()
await page.waitForURL('**/gold-list/')
check(true, 'Gold List opens /gold-list/')
// No two big buttons go to the same place (Anthony, 2026-12-14).
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: 'Guests in house', exact: true }).waitFor()
const bigHrefs = await page
  .getByRole('navigation', { name: 'Quick actions' })
  .getByRole('link')
  .evaluateAll((links) => links.map((l) => l.getAttribute('href')))
check(
  bigHrefs.length === 4 && new Set(bigHrefs).size === 4,
  `the four big buttons go to four different places (${bigHrefs.join(' ')})`,
)

// The menu reaches every screen with no page reload.
await page.evaluate(() => (window.__noReload = true))
for (const [label, heading] of [
  ['Check-Ins', 'Check-Ins'],
  ['Rooms', 'Rooms'],
  ['In house', 'In house'],
  ['Gold List', 'Gold List'],
  ['Home', /^Good/],
]) {
  await page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('link', { name: label, exact: true })
    .click()
  await page.getByRole('heading', { level: 1, name: heading }).waitFor()
  const current = await page
    .getByRole('navigation', { name: 'Screens' })
    .getByRole('link', { name: label, exact: true })
    .getAttribute('aria-current')
  check(current === 'page', `the menu marks ${label} as the screen you are on`)
}
check(await page.evaluate(() => window.__noReload === true), 'moving between screens never reloads')

// A new venue: Getting ready, with the first step to do.
db.rooms = []
db.stays = []
db.gold = []
db.tvs = []
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { name: 'Getting ready' }).waitFor()
check(
  (await page.locator('section[aria-labelledby="getting-ready"]').innerText()).includes(
    '0 of 3 done',
  ),
  'a new venue sees Getting ready, 0 of 3 done',
)
await shot('h2-home-new')
await page.getByRole('link', { name: /Add your rooms/ }).click()
await page.waitForURL('**/rooms/')
check(true, 'Add your rooms opens Rooms')
db.rooms = rooms
db.stays = stays
db.gold = gold
db.tvs = [{ room_id: rooms[0].id, paired_at: ago(50), last_seen_at: ago(0.1) }]

// ===== 2. As front desk ======================================================
db.role = 'front_desk'
// The role word shows from 600px up; a phone keeps only what fits.
await page.setViewportSize({ width: 1280, height: 900 })
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: 'See rooms' }).waitFor()
check(
  !(await page.getByRole('link', { name: 'Pair a TV' }).isVisible()),
  'front desk gets See rooms in place of Pair a TV',
)
await page.getByRole('button', { name: 'Menu', exact: true }).click()
const deskMenu = await page.getByRole('menu', { name: 'Menu' }).innerText()
await page.keyboard.press('Escape')
check(
  deskMenu.includes('Front desk') && !deskMenu.includes('Removed'),
  'the menu says Front desk, with no Removed',
)
db.role = 'owner'

// ===== 3. Widths =============================================================
for (const width of [320, 360, 390, 768, 1024, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/home/`)
  await page.getByText('3 of 8 rooms in use today').waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  // Tiles in one row are the same height, and line up at the top.
  const boxes = await page
    .locator('nav[aria-label="Quick actions"] a')
    .evaluateAll((els) =>
      els
        .map((e) => e.getBoundingClientRect())
        .map((r) => [Math.round(r.top), Math.round(r.height)]),
    )
  const rows = new Map()
  for (const [top, h] of boxes) rows.set(top, [...(rows.get(top) ?? []), h])
  check(
    [...rows.values()].every((hs) => new Set(hs).size === 1),
    `the big buttons line up at ${width}`,
  )
  if (width === 1280) await shot('h3-home-desktop')
  if (width === 320) await shot('h4-home-320')
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('home')
