// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv-concierge.mjs: the Concierge on a hotel room's TV (BUILD 4.2),
 * worked with the remote's keys in a real browser, with a stand-in Worker.
 *
 * Checks: the loop points to it; an arrow or OK opens it and the loop
 * waits; Good to know comes first, then what the hotel offers, without what
 * it switched off; the arrows move one tile and never wrap; OK asks for a
 * plain thing at once and says so; a thing with a time opens its choices,
 * and the time picked is what is sent; a double press sends once; each
 * tile shows its own request's state; Back goes back, then closes; a
 * minute with no press closes it; the Wi-Fi QR code joins the right
 * network; every answer reads in plain words; an empty room says requests
 * open at check in; no guest name; it fits a 720p, 1080p and 4K screen.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/tv-concierge.mjs [folder for screenshots]
 */
import { check, chromium, finish, json, serve, shotsFolder, layoutWordFaults } from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const TOKEN = 'tv1'.padEnd(43, 'x')

// ===== 1. A stand-in Worker ==================================================
const tv = {
  guest: true,
  off: ['taxi'],
  asks: [],
  answer: 'ok',
  slow: 0,
  sent: [],
  fail: false,
  dial: [{ number: '0', label: 'Front Desk' }],
}
async function worker(route) {
  const request = route.request()
  const path = new URL(request.url()).pathname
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
      opinionsDue: false,
      details: {
        wifiName: 'Palm-Guest',
        wifiPassword: 'sun;shine',
        breakfastFrom: '06:30',
        breakfastTo: '10:30',
        checkoutTime: '12:00',
        dial: tv.dial,
      },
      dishes: [],
    })
  if (path === '/api/tv/concierge')
    return json(route, { kind: 'hotel', off: tv.off, guest: tv.guest, asks: tv.asks })
  if (path === '/api/tv/ask') {
    if (tv.fail) return route.abort()
    const body = JSON.parse(request.postData() ?? '{}')
    tv.sent.push(body)
    if (tv.answer === 'ok')
      tv.asks = [{ ...body, askedAt: new Date().toISOString(), doneAt: null }, ...tv.asks]
    if (tv.slow) await new Promise((r) => setTimeout(r, tv.slow))
    return json(
      route,
      { result: tv.answer },
      tv.answer === 'ok' || tv.answer === 'asked' ? 200 : 409,
    )
  }
  return json(route, { error: 'not_found' }, 404)
}

const browser = await chromium.launch()
const errors = []
async function openTv({ width = 1920, height = 1080, clock = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height } })
  await context.addInitScript((t) => localStorage.setItem('amara-guest-tv-token', t), TOKEN)
  await context.route(`${site.base}/api/**`, worker)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  if (clock) await page.clock.install()
  await page.goto(`${site.base}/tv/`)
  await page.getByRole('region', { name: 'Welcome' }).waitFor()
  return { context, page }
}
const panel = (page) => page.getByRole('region', { name: 'Concierge' })
const tiles = (page) => panel(page).getByRole('listitem')
const focused = (page) => page.evaluate(() => document.activeElement?.textContent ?? '')
const status = (page) => panel(page).getByRole('status').innerText()
const press = async (page, ...keys) => {
  for (const k of keys) await page.keyboard.press(k)
}

// ===== 2. The loop points to it; an arrow opens it ===========================
let { context, page } = await openTv()
check(
  await page.getByRole('button', { name: 'Press OK for the Concierge' }).isVisible(),
  'the loop says "Press OK for the Concierge"',
)
await press(page, 'ArrowRight')
await panel(page).waitFor()
check(
  !(await page.getByRole('region', { name: 'Welcome' }).isVisible()),
  'an arrow opens the Concierge over the loop',
)
await tiles(page).nth(10).waitFor()
const names = await tiles(page).evaluateAll((els) =>
  els.map((e) => e.querySelectorAll('span')[1].textContent),
)
check(names[0] === 'Good to know', 'Good to know comes first')
check(
  names.length === 12 && !names.includes('A taxi') && names.includes('Wake up call'),
  `the hotel's offer, without what it switched off (${names.join(', ')})`,
)
check((await focused(page)).includes('Good to know'), 'the remote starts on the first tile')
await page.waitForTimeout(800)
await page.screenshot({ path: `${SHOTS}/c1-concierge-1080.png` })

// ===== 3. Moving, and asking for something plain =============================
await press(page, 'ArrowLeft')
check((await focused(page)).includes('Good to know'), 'left at the corner stays put')
await press(page, 'ArrowUp')
check((await focused(page)) === 'Exit app', 'up from the top row reaches Exit app')
await press(page, 'ArrowDown')
check((await focused(page)).includes('Good to know'), 'and down comes back to the same tile')
await press(page, 'ArrowRight')
check((await focused(page)).includes('Fresh towels'), 'right moves one tile')
tv.slow = 400
await press(page, 'Enter', 'Enter')
await page.waitForTimeout(900)
tv.slow = 0
check(
  tv.sent.length === 1 && tv.sent[0].kind === 'towels' && tv.sent[0].choice === null,
  `OK asks once, even pressed twice (${JSON.stringify(tv.sent)})`,
)
check(
  (await status(page)) === 'Thank you. The team has your request: fresh towels.',
  'it says the team has the request',
)
await panel(page)
  .getByText(/^Asked at \d/)
  .waitFor()
check(true, 'the towels tile shows when it was asked')

// ===== 4. Something with a time ==============================================
// Tiles 4 across: Good to know, towels, pillows, toiletries / cleaning,
// laundry, room service, drinks / wake up call, late checkout, call me,
// airport. From the towels: down twice is late checkout, left is wake up.
await press(page, 'ArrowDown', 'ArrowDown', 'ArrowLeft')
check((await focused(page)).includes('Wake up call'), 'down and left reach the wake up call')
await press(page, 'Enter')
const choices = panel(page).getByRole('listitem')
await panel(page).getByRole('heading', { name: 'What time should we wake you?' }).waitFor()
check((await choices.count()) === 16, 'it offers 16 times, 4 am to 11:30 am')
await page.waitForTimeout(800)
await page.screenshot({ path: `${SHOTS}/c2-wake-up-1080.png` })
await press(page, 'Escape')
check(
  (await tiles(page).count()) === 12 && tv.sent.length === 1,
  'Back from the choices returns to the tiles, sending nothing',
)
await press(page, 'Enter', 'ArrowDown', 'Enter')
await page.waitForTimeout(500)
check(
  JSON.stringify(tv.sent[1]) === '{"kind":"wake_up","choice":"06:00"}',
  `the time picked is the time sent (${JSON.stringify(tv.sent[1])})`,
)
check(
  (await status(page)) === 'Thank you. The team has your request: wake up call, 6 am.',
  'it says the time back',
)

// ===== 5. Good to know, then Back closes =====================================
await press(page, 'ArrowUp', 'ArrowUp', 'Enter')
const qr = await panel(page).locator('[data-qr]').getAttribute('data-qr')
check(qr === 'WIFI:T:WPA;S:Palm-Guest;P:sun\\;shine;;', `the QR code joins the Wi-Fi (${qr})`)
const info = await panel(page).innerText()
check(/6:30 am to 10:30 am/.test(info) && /Front Desk/.test(info), 'meals and numbers are there')
await page.waitForTimeout(800)
await page.screenshot({ path: `${SHOTS}/c3-good-to-know-1080.png` })
await press(page, 'Escape', 'Escape')
await page
  .getByRole('region', { name: 'Welcome' })
  .waitFor({ timeout: 15_000 })
  .catch(() => {})
check(!(await panel(page).isVisible()), 'Back, then Back again, closes the Concierge')
check(!/test guest|ada/i.test(await page.locator('main').innerText()), 'no guest name on the TV')
await context.close()

// ===== 6. Every answer in plain words ========================================
for (const [answer, words] of [
  ['asked', 'The team already has this request. Thank you for your patience.'],
  ['busy', 'For anything more, please call the front desk from your room phone.'],
  ['no_guest', 'Requests open once a guest is checked in to this room.'],
  ['fail', 'That did not send. Please try again, or call the front desk.'],
]) {
  tv.answer = answer
  tv.fail = answer === 'fail'
  ;({ context, page } = await openTv())
  await press(page, 'Enter')
  await tiles(page).nth(10).waitFor()
  await press(page, 'ArrowRight', 'ArrowRight', 'Enter')
  await page.waitForTimeout(600)
  check((await status(page)) === words, `"${answer}" reads: ${words}`)
  await context.close()
}
tv.answer = 'ok'
tv.fail = false

// ===== 7. An empty room, and a minute with no press ==========================
tv.guest = false
tv.asks = []
;({ context, page } = await openTv({ clock: true }))
await press(page, 'Enter')
await panel(page).getByText('Requests open once a guest is checked in to this room.').waitFor()
check(true, 'an empty room says requests open at check in')
await page.clock.runFor(30_000)
await press(page, 'ArrowRight')
await page.clock.runFor(45_000)
check(await panel(page).isVisible(), 'a press keeps it open past the first minute')
await page.clock.runFor(20_000)
check(!(await panel(page).isVisible()), 'a minute with no press returns to the pictures')
await context.close()
tv.guest = true

// The most a hotel can offer: nothing switched off, a number for each, and
// every one asked for (2026-12-28: the thirteenth tile ran off the screen).
tv.off = []
tv.dial = [
  { number: '0', label: 'Front Desk' },
  { number: '1', label: 'Room Service' },
  { number: '2', label: 'Housekeeping' },
]
const asked = [
  'towels',
  'pillows',
  'toiletries',
  'cleaning',
  'laundry',
  'room_service',
  'wake_up',
].map((kind) => ({ kind, choice: null, askedAt: '2026-12-28T21:12:00Z', doneAt: null }))
// ===== 8. It fits a 720p, 1080p and 4K screen ================================
for (const [name, width, height, guest] of [
  ['720p, empty room', 1280, 720, false],
  ['720p', 1280, 720],
  ['1080p', 1920, 1080],
  ['4K', 3840, 2160],
]) {
  tv.guest = guest !== false
  tv.asks = tv.guest ? asked : []
  ;({ context, page } = await openTv({ width, height }))
  await press(page, 'Enter')
  await tiles(page).nth(12).waitFor()
  await page.waitForTimeout(900)
  const boxes = await page.evaluate(() =>
    [...document.querySelectorAll('[aria-label="Concierge"] *')].map((el) => {
      const r = el.getBoundingClientRect()
      return { right: r.right, bottom: r.bottom, left: r.left, top: r.top }
    }),
  )
  const inside = boxes.every(
    (b) => b.left >= 0 && b.top >= 0 && b.right <= width + 0.5 && b.bottom <= height + 0.5,
  )
  const cut = await tiles(page).evaluateAll((els) =>
    els.filter((el) => el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent),
  )
  check(cut.length === 0, `no word runs out of its tile at ${name} (${cut.join(' | ')})`)
  check(inside, `the whole Concierge is on a ${name} screen`)
  {
    const faults = await layoutWordFaults(page)
    check(faults.length === 0, `nothing wraps or spills at ${name} (${faults.join(' | ')})`)
  }
  if (name === '720p') await page.screenshot({ path: `${SHOTS}/c4-concierge-720.png` })
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('TV Concierge')
