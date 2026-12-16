// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv-menu.mjs: the kitchen's menu in a room's TV Concierge
 * (HOTEL-OPS.md item 4), worked with the remote's keys in a real browser,
 * with a stand-in Worker.
 *
 * Checks: each tile shows the number to dial for its job, found by the
 * hotel's own names; Room service says "Order from our menu" and OK opens
 * the menu, by section, with prices; right adds, left takes away, never
 * below 0 or above 20; the total adds up; Send order with nothing chosen
 * sends nothing; the order sent is dish ids and counts only, never a price
 * or a name; a double press sends once; sent, it returns to the tiles and
 * says so; a dish that ran out keeps the menu and what was chosen; the
 * kitchen already preparing says so; an empty room does not open the menu;
 * a long dish name never wraps; it fits a 720p, 1080p and 4K screen.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/tv-menu.mjs [folder for screenshots]
 */
import { check, chromium, finish, json, serve, shotsFolder, layoutWordFaults } from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const TOKEN = 'tv1'.padEnd(43, 'x')
const D1 = '11111111-1111-4111-8111-111111111111'
const D2 = '22222222-2222-4222-8222-222222222222'
const D3 = '33333333-3333-4333-8333-333333333333'

// ===== 1. A stand-in Worker ==================================================
const MENU = [
  { id: D1, section: 'Mains', name: 'Jollof rice', priceMinor: 450000 },
  {
    id: D3,
    section: 'Mains',
    name: 'Peppered goat meat with fried plantain, moi moi and a side of coleslaw',
    priceMinor: 1250000,
  },
  { id: D2, section: 'Drinks', name: 'Chapman', priceMinor: 250000 },
]
const tv = { guest: true, answer: 'ok', slow: 0, sent: [] }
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
        wifiPassword: 'sunshine',
        breakfastFrom: null,
        breakfastTo: null,
        checkoutTime: '12:00',
        dial: [
          { number: '0', label: 'Reception' },
          { number: '2', label: 'House Keeping' },
          { number: '5', label: 'Kitchen' },
        ],
      },
      dishes: [],
    })
  if (path === '/api/tv/concierge')
    return json(route, { kind: 'hotel', off: [], guest: tv.guest, asks: [], menu: MENU })
  if (path === '/api/tv/order') {
    tv.sent.push(JSON.parse(request.postData() ?? '{}'))
    if (tv.slow) await new Promise((r) => setTimeout(r, tv.slow))
    return json(route, { result: tv.answer }, tv.answer === 'ok' ? 200 : 409)
  }
  if (path === '/api/tv/ask') {
    tv.sent.push({ ask: JSON.parse(request.postData() ?? '{}') })
    return json(route, { result: tv.guest ? 'ok' : 'no_guest' }, tv.guest ? 200 : 409)
  }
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
  await page.goto(`${site.base}/tv/`)
  await page.getByRole('region', { name: 'Welcome' }).waitFor()
  return { context, page }
}
const panel = (page) => page.getByRole('region', { name: 'Concierge' })
const tiles = (page) => panel(page).getByRole('listitem')
const menu = (page) => page.getByLabel('Room service', { exact: true })
const status = (page) => panel(page).getByRole('status').innerText()
const counts = (page) =>
  menu(page)
    .locator('[data-at] span:nth-child(3) > span')
    .evaluateAll((els) => els.map((e) => Number(e.textContent)))
const press = async (page, ...keys) => {
  for (const k of keys) await page.keyboard.press(k)
}
// To Room service: Good to know, towels, pillows, toiletries / cleaning,
// laundry, room service.
async function toMenu(page) {
  await press(page, 'Enter')
  await tiles(page).nth(10).waitFor()
  await page.waitForTimeout(300)
  await press(page, 'ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter')
}

// ===== 2. The numbers to dial, and the menu opening ==========================
let { context, page } = await openTv()
await press(page, 'Enter')
await tiles(page).nth(10).waitFor()
const tileText = await tiles(page).evaluateAll((els) => els.map((e) => e.innerText))
const tile = (title) => tileText.find((t) => t.includes(title)) ?? ''
check(/or dial 2/.test(tile('Fresh towels')), 'towels show "or dial 2", the housekeeping number')
check(/or dial 5/.test(tile('Room service')), 'room service shows the kitchen number')
check(/or dial 0/.test(tile('A taxi')), 'a taxi shows the reception number')
check(/Order from our menu/.test(tile('Room service')), 'room service says "Order from our menu"')
await press(page, 'ArrowDown', 'ArrowRight', 'ArrowRight', 'Enter')
await menu(page).waitFor()
const words = await menu(page).innerText()
check(
  /MAINS[\s\S]*Jollof rice[\s\S]*₦4,500[\s\S]*DRINKS[\s\S]*Chapman[\s\S]*₦2,500/i.test(words),
  'the menu shows the dishes by section, with prices',
)
check(/dial 5 for the kitchen/.test(words), 'it says the kitchen number too')
await page.waitForTimeout(800)
await page.screenshot({ path: `${SHOTS}/m1-menu-1080.png` })

// ===== 3. Choosing with the remote ===========================================
// Send order with nothing chosen: nothing goes.
await press(page, 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter')
await page.waitForTimeout(300)
check(tv.sent.length === 0, 'Send order with nothing chosen sends nothing')
await press(page, 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp')
await press(page, 'ArrowRight', 'Enter', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft')
check(
  JSON.stringify(await counts(page)) === '[0,0,0]',
  'right and OK add, left takes away, never below 0',
)
await press(page, 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowRight')
for (let i = 0; i < 25; i++) await press(page, 'ArrowRight')
check(JSON.stringify(await counts(page)) === '[2,0,20]', 'never more than 20 of a dish')
for (let i = 0; i < 19; i++) await press(page, 'ArrowLeft')
const send = menu(page).getByRole('button', { name: /Send order/ })
check(/₦11,500/.test(await send.innerText()), 'the total adds up: 2 Jollof and a Chapman, ₦11,500')
await page.waitForTimeout(500)
await page.screenshot({ path: `${SHOTS}/m2-chosen-1080.png` })
{
  const faults = await layoutWordFaults(page)
  check(faults.length === 0, `a long dish name never wraps (${faults.join(' | ')})`)
}

// ===== 4. Sending ============================================================
tv.slow = 400
await press(page, 'ArrowDown', 'Enter', 'Enter')
await page.waitForTimeout(900)
tv.slow = 0
check(tv.sent.length === 1, `a double press sends once (${tv.sent.length})`)
check(
  JSON.stringify(tv.sent[0]) ===
    JSON.stringify({
      items: [
        { dish: D1, qty: 2 },
        { dish: D2, qty: 1 },
      ],
    }),
  `only dish ids and counts are sent, never a price (${JSON.stringify(tv.sent[0])})`,
)
check(!(await menu(page).isVisible()), 'sent, it returns to the tiles')
check((await status(page)) === 'Thank you. The kitchen has your order.', 'and says so')
await context.close()

// ===== 5. Ran out, already preparing, an empty room ==========================
for (const [answer, said, stays] of [
  ['sold_out', 'Something you chose has just run out. Please choose again.', true],
  [
    'asked',
    'The kitchen is already preparing your order. For more, please call the kitchen.',
    true,
  ],
]) {
  tv.answer = answer
  tv.sent = []
  ;({ context, page } = await openTv())
  await toMenu(page)
  await menu(page).waitFor()
  await press(page, 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter')
  await page.waitForTimeout(500)
  check((await status(page)) === said, `"${answer}" reads: ${said}`)
  check(
    (await menu(page).isVisible()) === stays && JSON.stringify(await counts(page)) === '[1,0,0]',
    `"${answer}" keeps the menu and what was chosen`,
  )
  await context.close()
}
tv.answer = 'ok'
tv.guest = false
tv.sent = []
;({ context, page } = await openTv())
await toMenu(page)
await page.waitForTimeout(500)
check(!(await menu(page).isVisible()), 'an empty room does not open the menu')
check(
  (await status(page)) === 'Requests open once a guest is checked in to this room.',
  'and says requests open at check in',
)
await context.close()
tv.guest = true

// ===== 6. It fits a 720p, 1080p and 4K screen ================================
for (const [name, width, height] of [
  ['720p', 1280, 720],
  ['1080p', 1920, 1080],
  ['4K', 3840, 2160],
]) {
  ;({ context, page } = await openTv({ width, height }))
  await toMenu(page)
  await menu(page).waitFor()
  await press(page, 'ArrowRight')
  await page.waitForTimeout(900)
  const inside = await page.evaluate(
    ([w, h]) =>
      [...document.querySelectorAll('[aria-label="Concierge"] *')]
        .filter((el) => !el.closest('[role="list"]'))
        .every((el) => {
          const r = el.getBoundingClientRect()
          return r.left >= 0 && r.top >= 0 && r.right <= w + 0.5 && r.bottom <= h + 0.5
        }),
    [width, height],
  )
  const sendBox = await menu(page)
    .getByRole('button', { name: /Send order/ })
    .boundingBox()
  check(
    inside && sendBox && sendBox.y + sendBox.height <= height,
    `the menu and Send order are on a ${name} screen`,
  )
  const faults = await layoutWordFaults(page)
  check(faults.length === 0, `nothing wraps or spills at ${name} (${faults.join(' | ')})`)
  if (name === '720p') await page.screenshot({ path: `${SHOTS}/m3-menu-720.png` })
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('TV menu')
