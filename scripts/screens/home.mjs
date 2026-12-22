// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/home.mjs: use Home and the frame around every staff screen, as an
 * owner and as front desk, with made up guests.
 *
 * Checks: the greeting by name (nice to meet you the first time, then
 * never the same words twice running) and how full the venue is, the four
 * big buttons each land on the right screen, the four numbers match the
 * data, Home's order (HOME-SCREEN.md), the Arrivals chart, its periods,
 * its reading of one slot and its note, the banner and the bell for
 * requests waiting, In house now shows three guests and no phone numbers,
 * no Gold List card,
 * Getting ready shows until the venue is set up, the menu reaches every
 * screen without a reload, front desk sees See rooms in place of Pair a TV,
 * and nothing is wider than the screen from 320 to 1920.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/home.mjs [folder for screenshots]
 */
import { check, chromium, finish, serve, shotsFolder, signedIn, SUPA } from './lib.mjs'
import { ago, gold, newHotel, rooms, stays } from './hotel.mjs'

const GREETING =
  /^(Good (morning|afternoon|evening)|Welcome back|Nice to see you (again|this evening)|Hope the day is going well|Night owl|Working late|Quiet night|Nice to meet you), Amarachi\.$/

const SHOTS = shotsFolder()
const site = serve()
const db = newHotel()
db.name = 'Amarachi Test'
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
await page.getByRole('heading', { level: 1, name: 'Nice to meet you, Amarachi.' }).waitFor()
check(true, 'the first sign in says Nice to meet you, by first name')
const heading = () => page.getByRole('heading', { level: 1 }).innerText()
await page.reload()
await page.getByText('3 of 8 rooms in use today').waitFor()
check((await heading()) === 'Nice to meet you, Amarachi.', 'the greeting stays put in the same tab')
// A new sign in (a new tab) greets afresh, never with the last words.
let last = await heading()
let fresh = true
let goods = 0
for (let i = 0; i < 6; i++) {
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
  await page.getByText('3 of 8 rooms in use today').waitFor()
  const now = await heading()
  if (now === last || !GREETING.test(now) || now.startsWith('Nice to meet')) fresh = false
  if (now.startsWith('Good ')) goods += 1
  last = now
}
check(goods <= 1, `Good morning, afternoon or evening is said once in 24 hours (${goods})`)
check(fresh, `each new sign in greets by name, never twice the same (last: ${last})`)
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
  (await page.locator('section[aria-labelledby="gold"]').count()) === 0,
  'no Gold List card on Home',
)
// Anthony's order: buttons, numbers, Arrivals, then In house.
const order = await page
  .locator('main nav[aria-label="Quick actions"], main section')
  .evaluateAll((els) =>
    els.map((e) => e.getAttribute('aria-label') ?? e.getAttribute('aria-labelledby')),
  )
check(
  order.join(',') === 'Quick actions,Today,arrivals,in-house',
  `Home's order: buttons, numbers, Arrivals, In house (${order.join(',')})`,
)

// ===== 1b. Arrivals ==========================================================
const arrivals = page.locator('section[aria-labelledby="arrivals"]')
await arrivals.locator('svg').waitFor()
const total = () => arrivals.locator('span').filter({ hasText: /^\d+$/ }).first().innerText()
check((await total()) === '18', 'Arrivals: 18 in the last 7 days')
check((await arrivals.innerText()).includes('▲ 13%'), 'up 13 per cent on the 7 days before')
const note = await arrivals.locator('p').last().innerText()
check(
  /^18 guests arrived in the last 7 days, up 13 per cent on the 7 days before\. Busiest on \w+day, with 6\.$/.test(
    note,
  ),
  `the note reads true (${note})`,
)
check(
  (await arrivals.getByRole('img').getAttribute('aria-label')) === note,
  'the chart tells a screen reader the same as the note',
)
for (const [label, sum, words] of [
  ['Year', '691', 'last 12 months'],
  ['Month', '60', 'last 30 days'],
  ['Week', '18', 'last 7 days'],
]) {
  await arrivals.getByRole('button', { name: label, exact: true }).click()
  await arrivals.getByText(`Guests who checked in, ${words}`).waitFor()
  const pressed = await arrivals
    .getByRole('button', { name: label, exact: true })
    .getAttribute('aria-pressed')
  if (sum) await arrivals.getByText(sum, { exact: true }).waitFor()
  check(pressed === 'true', `${label} shows ${words}${sum ? `, ${sum} guests` : ''}`)
}
// Hover or touch reads one slot; the arrow keys move along.
const plot = arrivals.getByRole('img')
const box = await plot.boundingBox()
await page.mouse.move(box.x + box.width - 12, box.y + box.height / 2)
const read = await arrivals.locator('p[aria-live]').innerText()
check(/: 1 guest, 3 the 7 days before$/.test(read), `hovering the last day reads it (${read})`)
await plot.focus()
await page.keyboard.press('ArrowLeft')
check(
  /: 6 guests, 3 the 7 days before$/.test(await arrivals.locator('p[aria-live]').innerText()),
  'the left arrow moves to the day before',
)
await page.keyboard.press('Tab')
await shot('h1b-arrivals', false)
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
  ['Home', /Amarachi\.$/],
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

// ===== 1c. Requests waiting: the banner on Home, and the bell ==================
const asked = (n, kind, room, mins) => ({
  id: `rq-${n}`,
  stay_id: stays[0].id,
  kind,
  choice: null,
  items: null,
  asked_at: ago(mins / 60),
  done_at: null,
  room: { number: room, name: null },
})
check(
  (await page.getByRole('link', { name: 'Requests: none waiting for you' }).count()) === 1,
  'the bell says none waiting',
)
// An admin only watches: no Requests button on Home.
check(
  (await page.getByRole('navigation', { name: 'Quick actions' }).getByText('Requests').count()) ===
    0,
  'an admin has no Requests button on Home',
)
db.role = 'front_desk'
db.requests = [asked(1, 'towels', '101', 5), asked(2, 'cleaning', '102', 2)]
await page.goto(`${site.base}/home/`)
const banner = page.getByRole('status').filter({ hasText: 'waiting for your action' })
await banner.waitFor()
check(
  (await banner.innerText()).includes('You have 2 requests waiting for your action.'),
  'the banner says You have 2 requests waiting for your action',
)
const bell = page.getByRole('link', { name: 'Requests: 2 waiting for you' })
check((await bell.innerText()).trim() === '2', 'the bell shows 2')
const bannerTop = (await banner.boundingBox()).y
const colour = await banner.evaluate((el) => getComputedStyle(el).backgroundColor)
check(colour === 'rgb(179, 35, 26)', `the banner is red (${colour})`)
const heroTop = (await page.locator('main header').first().boundingBox()).y
check(bannerTop < heroTop, 'the banner sits above everything else on Home')
await shot('h1c-waiting', false)
const quick = page.getByRole('navigation', { name: 'Quick actions' })
check(
  (await quick.getByRole('link', { name: /^Requests/ }).innerText()).replace(/\s+/g, ' ').trim() ===
    'Requests 2',
  'front desk has a Requests button with the count 2',
)
// The X asks first; Cancel keeps the banner; removing it keeps the button.
await banner.getByRole('button', { name: 'Remove this banner' }).click()
const ask = page.getByRole('alertdialog')
await ask.waitFor()
check(
  /2 guests are waiting/.test(await ask.innerText()),
  'the X asks first, and says how many are waiting',
)
await ask.getByRole('button', { name: 'Cancel' }).click()
check(await banner.isVisible(), 'Cancel keeps the banner')
await banner.getByRole('button', { name: 'Remove this banner' }).click()
await ask.getByRole('button', { name: 'Remove the banner' }).click()
await banner.waitFor({ state: 'detached' })
check(
  (await quick.getByRole('link', { name: /^Requests/ }).innerText()).includes('2'),
  'with the banner removed, the Requests button still shows 2',
)
// Removed, it stays away for these, and comes back when a newer one arrives,
// even when the count is no higher than it was.
await page.reload()
await quick.waitFor()
await page.waitForTimeout(500)
check((await banner.count()) === 0, 'removed, it stays away after a refresh')
db.requests = [asked(1, 'towels', '101', 5), asked(3, 'taxi', '103', 0)]
await page.reload()
await banner.waitFor()
check(
  (await banner.innerText()).includes('Room 103: A taxi'),
  'a newer request brings it back, with the same count, naming the newest',
)
check(
  (await page.getByRole('heading', { name: /Requests for you/ }).count()) === 0,
  'Home does not list the requests as well',
)
await banner.getByRole('link', { name: 'Open' }).click()
await page.getByRole('heading', { level: 1, name: 'Requests' }).waitFor()
check((await banner.count()) === 0, 'Open goes straight to Requests, and no banner sits over it')
await page.getByRole('button', { name: /^Done: Room 101/ }).click()
await page.getByRole('alertdialog').getByRole('button', { name: 'Mark done' }).click()
await page.getByRole('link', { name: 'Requests: 1 waiting for you' }).waitFor()
check(true, 'ticking one done takes the bell to 1 at once')
check(
  (await page.getByRole('link', { name: 'Requests: 1 waiting for you' }).count()) === 1,
  'the bell follows: 1',
)
await page.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name: 'Rooms' }).click()
await page.getByRole('heading', { level: 1, name: 'Rooms' }).waitFor()
check(
  (await banner.innerText()).includes('You have 1 request waiting for your action.'),
  'the banner is on Rooms too, with 1 left, said in the singular',
)
check(
  (await page.getByRole('link', { name: 'Requests: 1 waiting for you' }).count()) === 1,
  'the bell shows on every screen',
)
db.role = 'admin'
db.requests = []

// The chart cannot load: it says so, and Try again works.
db.arrivalsFail = true
await page.evaluate(() => sessionStorage.clear())
await page.goto(`${site.base}/home/`)
await page.getByText('3 of 8 rooms in use today').waitFor()
await arrivals.getByRole('button', { name: 'Month', exact: true }).click()
await arrivals.getByText('The chart did not load. Please try again.').waitFor()
check(true, 'a chart that cannot load says so')
db.arrivalsFail = false
await arrivals.getByRole('button', { name: 'Try again' }).click()
await arrivals.getByText('60', { exact: true }).waitFor()
check(true, 'Try again loads it')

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
db.role = 'admin'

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
  const fits = await page.locator('section[aria-labelledby="arrivals"]').evaluate((card) => {
    const svg = card.querySelector('svg')
    return !!svg && svg.getBoundingClientRect().right <= card.getBoundingClientRect().right
  })
  check(fits, `the chart fits its card at ${width}`)
  // Every period button whole inside the card, its word not cut.
  const whole = await page.locator('section[aria-labelledby="arrivals"]').evaluate((card) => {
    const edge = card.getBoundingClientRect()
    return [...card.querySelectorAll('[aria-label="Period"] button')].every((b) => {
      const r = b.getBoundingClientRect()
      return r.left >= edge.left && r.right <= edge.right && b.scrollWidth <= b.clientWidth
    })
  })
  check(whole, `Week, Month and Year all show whole at ${width}`)
  if (width === 1280) await shot('h3-home-desktop')
  if (width === 320) await shot('h4-home-320')
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('home')
