// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/home.mjs: use Home and the frame around every staff screen, as an
 * owner and as front desk, with made up guests.
 *
 * Checks: how full the venue is (the greeting has its own check,
 * greeting.mjs), the four
 * big buttons each land on the right screen, the four numbers match the
 * data, Home's order (the chart itself: insights.mjs), the banner and the bell for
 * requests waiting, In house now shows the latest three guests and no phone numbers,
 * no Gold List card,
 * Getting ready shows until the venue is set up, the menu reaches every
 * screen without a reload, front desk has its own four buttons,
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
await page.getByText('3 of 8 rooms in use today').waitFor()
check(true, 'the banner says 3 of 8 rooms in use')

const value = (label) =>
  page
    .locator('section[aria-label="Today"] a', { hasText: label })
    .locator('span')
    .first()
    .innerText()
check((await value('In house')) === '3', 'In house: 3')
check((await value('Rooms free')) === '5', 'Rooms free: 5')
check((await value('Gold List')) === '2', 'Gold List: 2')
check((await value('TVs paired')) === '1', 'TVs paired: 1')

const inHouse = await page.locator('section[aria-labelledby="in-house"] li').allInnerTexts()
check(
  inHouse.length === 3 && inHouse[0].startsWith('201') && inHouse[2].startsWith('101'),
  `In house now, the latest first (${inHouse.map((t) => t.split('\n')[0]).join(',')})`,
)
check(
  inHouse[2].toLowerCase().includes('gold list') && inHouse[1].includes('First visit'),
  'each guest shows their visit or Gold List',
)
check(!(await page.locator('main').innerText()).includes('+234'), 'no phone number on Home')
check(
  (await page.locator('section[aria-labelledby="gold"]').count()) === 0,
  'no Gold List card on Home',
)
// Anthony's order: buttons, the numbers with Arrivals under them, then In house.
const order = await page
  .locator('main nav[aria-label="Quick actions"], main section')
  .evaluateAll((els) =>
    els.map((e) => e.getAttribute('aria-label') ?? e.getAttribute('aria-labelledby')),
  )
check(
  order.join(',') === 'Quick actions,Today,arrivals,in-house',
  `Home's order: buttons, numbers, the chart, In house (${order.join(',')})`,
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
  ['Pair a TV', '/tvs/'],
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
  ['Requests', 'Requests'],
  ['Rooms', 'Rooms'],
  ['Admin', 'Admin'],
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
db.tvs = [
  { tv_id: 'tv-1', name: null, room_id: rooms[0].id, paired_at: ago(50), last_seen_at: ago(0.1) },
]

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

// ===== 2. As front desk ======================================================
db.role = 'front_desk'
// The role word shows from 600px up; a phone keeps only what fits.
await page.setViewportSize({ width: 1280, height: 900 })
await page.goto(`${site.base}/home/`)
await quick.getByRole('link', { name: 'Check a guest in' }).waitFor()
const deskKeys = (await quick.getByRole('link').allInnerTexts()).map((t) => t.trim())
check(
  deskKeys.join(',') === 'Requests,Check a guest in,Guests in house,Gold List',
  `front desk's four big buttons, and no Pair a TV (${deskKeys.join(', ')})`,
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
  // The four numbers: one row, no label cut or on two lines.
  const numbers = await page.locator('section[aria-label="Today"] a').evaluateAll((els) =>
    els.map((e) => ({
      top: Math.round(e.getBoundingClientRect().top),
      whole: [...e.children].every((c) => c.scrollWidth <= e.clientWidth && c.offsetHeight < 34),
    })),
  )
  check(
    numbers.length === 4 && new Set(numbers.map((n) => n.top)).size === 1,
    `the numbers sit in one row at ${width}`,
  )
  check(
    numbers.every((n) => n.whole),
    `every number and its word shows whole at ${width}`,
  )
  if (width === 1280) await shot('h3-home-desktop')
  if (width === 320) await shot('h4-home-320')
}

// ===== 4. The greeting is taller on a tall desktop only (2026-12-24) =========
const bannerAt = async (width, height) => {
  await page.setViewportSize({ width, height })
  await page.goto(`${site.base}/home/`)
  await page.getByText('3 of 8 rooms in use today').waitFor()
  if (height === 1200) await shot('h5-home-tall', false)
  return Math.round((await page.locator('main header').boundingBox()).height)
}
const laptop = await bannerAt(1366, 700)
const monitor = await bannerAt(1920, 950)
const tall = await bannerAt(1920, 1200)
const phone = await bannerAt(390, 900)
check(
  laptop < 160 && phone < 160 && monitor >= 200 && tall >= 235,
  `the greeting: laptop ${laptop}, monitor ${monitor}, tall monitor ${tall}, phone ${phone}`,
)

// It has no sides (Anthony, 2026-12-28): it meets the top bar, the left bar and
// the right edge, and nothing scrolls sideways for it.
for (const width of [320, 390, 768, 1280, 1920, 2560]) {
  await page.setViewportSize({ width, height: 900 })
  await page.waitForTimeout(150)
  const at = await page.evaluate(() => {
    const box = (e) => e.getBoundingClientRect()
    const rail = [...document.querySelectorAll('nav[aria-label="Screens"]')]
      .map(box)
      .find((r) => r.height > r.width)
    const band = box(document.querySelector('main header'))
    return {
      left: band.left - (rail?.right ?? 0),
      right: document.documentElement.clientWidth - band.right,
      top: band.top - box(document.querySelector('header')).bottom,
      wide: document.documentElement.scrollWidth,
    }
  })
  check(
    at.left <= 0.5 && at.right <= 0.5 && Math.abs(at.top) <= 1 && at.wide <= width,
    `the greeting runs from edge to edge at ${width} (${JSON.stringify(at)})`,
  )
}

// ===== 5. White words read on the gold key: 4.5 to 1 (2026-12-26) ============
// The key is photographed without its words, and the lightest gold where they
// stand is measured against white.
for (const [width, height] of [
  [320, 900],
  [390, 900],
  [1366, 700],
  [1920, 1200],
]) {
  await page.setViewportSize({ width, height })
  await page.goto(`${site.base}/home/`)
  const words = page
    .getByRole('navigation', { name: 'Quick actions' })
    .getByRole('link', { name: 'Gold List' })
    .getByText('Gold List')
  await words.evaluate((el) => (el.style.color = 'transparent'))
  const picture = (await words.screenshot()).toString('base64')
  const least = await page.evaluate(async (png) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const pen = canvas.getContext('2d')
    pen.drawImage(image, 0, 0)
    const at = pen.getImageData(0, 0, Math.min(90, image.width), image.height).data
    const part = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)
    let low = 21
    for (let i = 0; i < at.length; i += 4) {
      const light = 0.2126 * part(at[i]) + 0.7152 * part(at[i + 1]) + 0.0722 * part(at[i + 2])
      low = Math.min(low, 1.05 / (light + 0.05))
    }
    return low
  }, picture)
  check(least >= 4.5, `white reads on the gold at ${width}: ${least.toFixed(1)} to 1`)
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('home')
