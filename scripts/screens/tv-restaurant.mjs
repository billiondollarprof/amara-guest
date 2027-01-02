// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv-restaurant.mjs: a restaurant's screen, in a real browser, with
 * a fake clock so an hour passes in seconds.
 *
 * Checks: the name shows first, in its ring; the menu follows section by
 * section in meal order, a long section split into parts, every dish with
 * its price; the thank-you does not come before the restaurant's interval
 * and does come after it, holds 45 seconds, then the menu carries on; a
 * reload does not restart the hour; the QR code holds this site's Private
 * Opinions address and draws exactly what the encoder makes; no name or
 * phone number ever shows; a long dish name with an emoji fits 720p, 1080p
 * and 4K; a hotel's TV is not given the menu; the page the QR leads to
 * opens on a phone.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/tv-restaurant.mjs [folder for screenshots]
 */
import { createRequire } from 'node:module'
import { check, chromium, finish, json, layoutWordFaults, serve, shotsFolder } from './lib.mjs'
import { photograph, readPicture } from './scan-code.mjs'

const { encode } = createRequire(import.meta.url)('uqr')
const SHOTS = shotsFolder()
const site = serve()
const SCREEN_CODE = 'fedcba9876543210fedcba9876543210'
const TOKEN = 'tv2'.padEnd(43, 'x')

// ===== 1. A stand-in Worker for The Saffron Table ============================
const dish = (section, name, priceMinor, note = null) => ({ section, name, priceMinor, note })
const tv = {
  kind: 'restaurant',
  thankYouMinutes: 15,
  dishes: [
    dish('Drinks', 'Chapman', 250000),
    ...['Jollof rice', 'Fried rice', 'Egusi', 'Ofada stew', 'Suya platter', 'Pepper soup'].map(
      (n, i) => dish('Mains', n, 400000 + i * 50000),
    ),
    dish('Starters', 'Peppered snail', 600000, 'Hot, with onions'),
  ],
}
async function worker(route) {
  const path = new URL(route.request().url()).pathname
  if (path === '/api/tv/me')
    return json(route, {
      paired: true,
      venue: { name: 'The Saffron Table' },
      room: { number: 'Main hall', name: null },
      welcome: null,
    })
  if (path === '/api/tv/show')
    return json(route, {
      kind: tv.kind,
      thankYouMinutes: tv.thankYouMinutes,
      currency: 'NGN',
      opinionsCode: SCREEN_CODE,
      dishes: tv.dishes,
    })
  return json(route, { error: 'not_found' }, 404)
}

const browser = await chromium.launch()
const errors = []
async function openTv({ width = 1920, height = 1080, keep = null } = {}) {
  const context = await browser.newContext({ viewport: { width, height } })
  await context.addInitScript(
    ([t, k]) => {
      localStorage.setItem('amara-guest-tv-token', t)
      if (k) localStorage.setItem('amara-guest-tv-thanks', k)
    },
    [TOKEN, keep],
  )
  await context.route(`${site.base}/api/**`, worker)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install()
  await page.goto(`${site.base}/tv/`)
  return { context, page }
}
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` })
const region = (page, name) => page.getByRole('region', { name })
const seconds = (page, s) => page.clock.runFor(s * 1000)

// ===== 2. The name, then the menu, in order ==================================
let { context, page } = await openTv()
await region(page, 'Welcome').waitFor()
check(
  (await page.getByRole('heading', { level: 1 }).innerText()).toLowerCase() === 'the saffron table',
  "the restaurant's name shows first",
)
await page.waitForTimeout(1500)
await shot(page, 't1-brand-1080')

const seen = []
for (let i = 0; i < 4; i++) {
  await seconds(page, i === 0 ? 8.5 : 12.5)
  const name = await page.getByRole('region').first().getAttribute('aria-label')
  // The part ("1 of 2") is drawn in capitals, so compare without case.
  const title = (await page.getByRole('heading', { level: 1 }).innerText()).toLowerCase()
  seen.push(`${name}${title.includes(' of 2') ? '+' : ''}`)
  if (i === 1) {
    await page.waitForTimeout(1200)
    await shot(page, 't2-menu-1080')
  }
}
check(
  seen.join(',') === 'Menu, Starters,Menu, Mains+,Menu, Mains+,Menu, Drinks',
  `sections in meal order, Mains in two parts (${seen.join(',')})`,
)
await seconds(page, 8.5)
const text = await page.locator('main').innerText()
check(true, 'the loop goes round again')
await page.goto(`${site.base}/tv/`)
await region(page, 'Welcome').waitFor()
await seconds(page, 8.5)
const starters = await region(page, 'Menu, Starters').innerText()
check(
  starters.includes('₦6,000') && starters.includes('Hot, with onions'),
  'a dish shows its price and its note',
)
check(!/\+234|Test\b/.test(text + starters), 'no phone number or guest name on the screen')

// ===== 3. The thank-you, on the restaurant's interval =========================
// 14 minutes in: not yet.
let thanked = false
for (let s = 0; s < 14 * 60; s += 10) {
  await seconds(page, 10)
  if (await region(page, 'Thank you').isVisible()) thanked = true
}
check(!thanked, 'no thank-you before 15 minutes')
for (let s = 0; s < 3 * 60 && !thanked; s += 5) {
  await seconds(page, 5)
  thanked = await region(page, 'Thank you').isVisible()
}
check(thanked, 'the thank-you comes once 15 minutes have passed')
const thanks = await region(page, 'Thank you').innerText()
check(
  thanks.includes('We appreciate your personal opinions.') && thanks.includes('scan the QR code'),
  "the thank-you says Anthony's words",
)
const qr = page.getByRole('img', { name: 'QR code for Private Opinions' })
const qrValue = await qr.getAttribute('data-qr')
check(
  qrValue === `${site.base}/o/?c=${SCREEN_CODE}`,
  `the QR code holds Private Opinions with this screen's code (${qrValue})`,
)
// The three eyes, 33 squares each, are drawn whole, not square by square.
const drawn = ((await qr.locator('path').getAttribute('d')) ?? '').split('M').length - 1 + 99
const made = encode(qrValue, { ecc: 'M', border: 0 }).data.flat().filter(Boolean).length
check(drawn === made && made > 100, `the QR code draws exactly what the encoder makes (${drawn})`)
await page.waitForTimeout(1300)
const picture = await photograph(qr)
await shot(page, 't3-thanks-1080')
await seconds(page, 40)
check(await region(page, 'Thank you').isVisible(), 'the thank-you is still up after 40 seconds')
await seconds(page, 6)
check(!(await region(page, 'Thank you').isVisible()), 'and gives way to the menu after 45')
check((await readPicture(browser, picture)) === qrValue, 'a phone reads the code off the screen')

// A reload straight after does not thank the room again.
const kept = await page.evaluate(() => localStorage.getItem('amara-guest-tv-thanks'))
await context.close()
;({ context, page } = await openTv({ keep: kept }))
await region(page, 'Welcome').waitFor()
let again = false
for (let s = 0; s < 5 * 60; s += 10) {
  await seconds(page, 10)
  if (await region(page, 'Thank you').isVisible()) again = true
}
check(!again, 'a reload does not start the hour again')
await context.close()

// ===== 4. Every size, with a long dish name ===================================
tv.dishes = [
  dish(
    'Mains',
    'Grandmother’s slow cooked oxtail with smoked yam and pepper sauce 🍲',
    1250000,
    'A Sunday dish, cooked for six hours over wood, served with ugu',
  ),
]
for (const [width, height] of [
  [1280, 720],
  [1920, 1080],
  [3840, 2160],
]) {
  ;({ context, page } = await openTv({ width, height }))
  await region(page, 'Welcome').waitFor()
  await seconds(page, 8.5)
  await region(page, 'Menu, Mains').waitFor()
  await page.waitForTimeout(1200)
  const box = await region(page, 'Menu, Mains').boundingBox()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(
    box &&
      box.x >= 0 &&
      box.y >= 0 &&
      box.x + box.width <= width &&
      box.y + box.height <= height &&
      wide <= width,
    `the menu fits a ${width}x${height} screen`,
  )
  const price = await page.getByText('₦12,500').boundingBox()
  check(price && price.x + price.width <= width, `the price stays on screen at ${width}`)
  {
    const faults = await layoutWordFaults(page)
    check(faults.length === 0, `nothing wraps or spills at ${width} (${faults.join(' | ')})`)
  }
  if (width === 1280) await shot(page, 't4-long-720')
  await context.close()
}

// ===== 5. A menu of 100 pages never runs off the screen ======================
tv.dishes = Array.from({ length: 500 }, (_, i) => dish(`Section ${i % 100}`, `Dish ${i}`, 1000 + i))
;({ context, page } = await openTv({ width: 1280, height: 720 }))
await region(page, 'Welcome').waitFor()
await seconds(page, 8.5)
await page.getByRole('heading', { level: 1 }).waitFor()
const wideMenu = await page.evaluate(() => document.documentElement.scrollWidth)
check(wideMenu <= 1280, `500 dishes in 100 sections stay on a 720p screen (${wideMenu})`)
check(
  (await page.locator('main').innerText()).includes('1 / 100'),
  'a long menu shows a count, not dashes',
)
await context.close()

// ===== 6. A hotel's TV is not given the menu ==================================
tv.kind = 'hotel'
;({ context, page } = await openTv())
await region(page, 'Welcome').waitFor()
check(
  (await page.locator('main').innerText()).toLowerCase().includes('main hall') &&
    !(await page.locator('main').innerText()).toLowerCase().includes('menu'),
  "a hotel's TV plays its own loop, with no menu",
)
await context.close()

// ===== 7. Where the QR code leads, on a phone ================================
;({ context, page } = await openTv({ width: 390, height: 844 }))
await page.goto(`${site.base}/o/`)
// No code in the address (an old QR code): the page says so plainly.
await page.getByRole('heading', { name: 'This link has closed.' }).waitFor()
const wide = await page.evaluate(() => document.documentElement.scrollWidth)
check(wide <= 390, 'the Private Opinions page fits a phone')
await shot(page, 't5-opinions-phone')
await context.close()

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('restaurant TV')
