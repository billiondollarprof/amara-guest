// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv-opinions.mjs: the Private Opinions card on a hotel room's TV
 * (BUILD 3.4), in a real browser with a fake clock.
 *
 * Checks: no card until the Worker says the stay is 24 hours old, and none
 * from an older Worker that does not say; when due, the TV opens on the
 * card, with the question and a QR code to /o/ and no guest name; it holds
 * about 3 minutes, then the loop carries on and the card does not come back
 * this wake; a stay that turns 24 hours old while the loop plays is asked
 * at the next page change; the card fits a 720p, 1080p and 4K screen.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/tv-opinions.mjs [folder for screenshots]
 */
import { check, chromium, finish, json, serve, shotsFolder } from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const TOKEN = 'tv1'.padEnd(43, 'x')
const STAY_CODE = '0123456789abcdef0123456789abcdef'

// ===== 1. A stand-in Worker ==================================================
// due: what /api/tv/show says (undefined: an older Worker that never sends it).
// staying: the code comes from check in, before the card is due.
const tv = { due: false, staying: false }
async function worker(route) {
  const path = new URL(route.request().url()).pathname
  if (path === '/api/tv/me')
    return json(route, {
      paired: true,
      venue: { name: 'The Palm Court' },
      room: { number: '101', name: null },
      welcome: null,
    })
  if (path === '/api/tv/show')
    return json(route, {
      kind: 'hotel',
      thankYouMinutes: 60,
      currency: 'NGN',
      ...(tv.due === undefined ? {} : { opinionsDue: tv.due }),
      opinionsCode: tv.due || tv.staying ? STAY_CODE : null,
      details: { wifiName: 'Palm-Guest', wifiPassword: 'sunshine-test', dial: [] },
      dishes: [],
    })
  return json(route, { error: 'not_found' }, 404)
}

const browser = await chromium.launch()
const errors = []
async function openTv({ width = 1920, height = 1080 } = {}) {
  const context = await browser.newContext({ viewport: { width, height } })
  await context.addInitScript((t) => localStorage.setItem('amara-guest-tv-token', t), TOKEN)
  await context.route(`${site.base}/api/**`, worker)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install()
  await page.goto(`${site.base}/tv/`)
  return { context, page }
}
const card = (page) => page.getByRole('region', { name: 'Private Opinions' })
const shown = (page) => page.getByRole('region').first().getAttribute('aria-label')

// Every page the loop shows over one full turn (name, 3 pictures, Good to know).
async function oneTurn(page) {
  const seen = []
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor((i === 0 ? 8.5 : 12.5) * 1000)
    seen.push(await shown(page))
  }
  return seen
}

// ===== 2. Not due, and an older Worker: no card ==============================
for (const due of [false, undefined]) {
  tv.due = due
  const { context, page } = await openTv()
  await page.getByRole('region', { name: 'Welcome' }).waitFor()
  const seen = await oneTurn(page)
  check(
    !seen.includes('Private Opinions'),
    `no card when the Worker says ${due === false ? 'not yet' : 'nothing'} (${seen.join(',')})`,
  )
  await context.close()
}

// ===== 3. Due at wake: the card first, for about 3 minutes ===================
tv.due = true
let { context, page } = await openTv()
await card(page).waitFor()
const words = await card(page).innerText()
check(
  (await page.getByRole('heading', { level: 1 }).innerText()) === 'How are you doing so far?',
  'the TV wakes on "How are you doing so far?"',
)
check(
  /Private Opinion/.test(words) && /Need anything else/.test(words) && /same QR code/.test(words),
  'it asks first, then says anything else can be ordered from the same code',
)
const qr = await card(page).locator('[data-qr]').getAttribute('data-qr')
check(
  qr === `${site.base}/o/?c=${STAY_CODE}`,
  `the QR code goes to Private Opinions with this stay's code (${qr})`,
)
check(!/ada|test guest/i.test(words), 'no guest name on the card')
check(
  (await page.locator('main').innerText()).toLowerCase().includes('room 101'),
  'it still says which room, quietly',
)
await page.waitForTimeout(1500)
await page.screenshot({ path: `${SHOTS}/o1-opinions-card-1080.png` })

await page.clock.runFor(170_000)
check(await card(page).isVisible(), 'it is still up at 2 minutes 50')
await page.clock.runFor(15_000)
check(!(await card(page).isVisible()), 'it has gone by 3 minutes 5')
const after = await oneTurn(page)
check(
  after.filter((p) => p === 'Private Opinions').length === 1 && after.at(-1) === 'Private Opinions',
  `the loop carries on, with the card once, at the end of the round (${after.join(',')})`,
)
await context.close()

// ===== 3b. From check in: once a round, after the pictures, for 25 seconds ====
tv.due = false
tv.staying = true
;({ context, page } = await openTv())
await page.getByRole('region', { name: 'Welcome' }).waitFor()
const round = await oneTurn(page)
check(
  round.at(-1) === 'Private Opinions' && round.indexOf('Private Opinions') === 4,
  `a new guest sees the pictures first, then the card (${round.join(',')})`,
)
await page.clock.runFor(20_000)
check(await card(page).isVisible(), 'it stays long enough to scan')
await page.clock.runFor(5_000)
check(
  await page.getByRole('region', { name: 'Welcome' }).isVisible(),
  'then the round starts again',
)
await context.close()
tv.staying = false

// ===== 4. The stay turns 24 hours old while the loop plays ===================
tv.due = false
;({ context, page } = await openTv())
await page.getByRole('region', { name: 'Welcome' }).waitFor()
tv.due = true
// The TV asks what to show once a minute; then the next page change asks.
await page.clock.runFor(61_000)
// Let the answer arrive (the network is real time, the clock is not).
await page.waitForTimeout(500)
await page.clock.runFor(12.5 * 1000)
check(await card(page).isVisible(), 'a stay that turns 24 hours old is asked at the next page')
await context.close()

// ===== 5. It fits a 720p, 1080p and 4K screen ================================
tv.due = true
for (const [name, width, height] of [
  ['720p', 1280, 720],
  ['1080p', 1920, 1080],
  ['4K', 3840, 2160],
]) {
  ;({ context, page } = await openTv({ width, height }))
  await card(page).waitFor()
  await page.waitForTimeout(1500)
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll('[aria-label="Private Opinions"] *')].map((el) => {
      const r = el.getBoundingClientRect()
      return { right: r.right, bottom: r.bottom, left: r.left, top: r.top }
    }),
  )
  const inside = boxes.every(
    (b) => b.left >= 0 && b.top >= 0 && b.right <= width + 0.5 && b.bottom <= height + 0.5,
  )
  check(inside, `the whole card is on a ${name} screen`)
  if (name === '720p') await page.screenshot({ path: `${SHOTS}/o2-opinions-card-720.png` })
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('TV Private Opinions card')
