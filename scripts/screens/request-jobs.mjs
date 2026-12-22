// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/request-jobs.mjs: each request lands with the job that does it, and the kitchen's room service goes on the bill (HOTEL-OPS.md
 * item 3, 20261216130000_request_jobs.sql), as the people who use it.
 *
 * Checks: an order from the TV's menu reads as its dishes and comes
 * ticked in the window; the kitchen sees room service only, housekeeping towels only, the
 * front desk everything, the bar nothing; Sent opens the
 * kitchen's window with the menu (no sold out dish, no dish without a
 * price); the count and the total add up; Cancel sends nothing; Done sends
 * the dishes once on a double tap, and nothing is left waiting;
 * the window fits a 320 phone; the guest's window in In house lists their
 * requests. Made up rooms and dishes only.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/request-jobs.mjs [folder for screenshots]
 */
import {
  SUPA,
  asking,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'
import { newHotel, rooms, stays } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const at = (m) => new Date(Date.now() - m * 60_000).toISOString()
const room = (i) => ({ number: rooms[i].number, name: null })
const stayIn = (i) => stays.find((s) => s.room_id === rooms[i].id)?.id ?? 'no-stay'
const fresh = () => [
  {
    id: 'r-food',
    stay_id: stayIn(0),
    kind: 'room_service',
    choice: null,
    asked_at: at(12),
    done_at: null,
    room: room(0),
  },
  {
    id: 'r-towels',
    stay_id: stayIn(2),
    kind: 'towels',
    choice: null,
    asked_at: at(5),
    done_at: null,
    room: room(2),
  },
  {
    id: 'r-taxi',
    stay_id: stayIn(0),
    kind: 'taxi',
    choice: 'now',
    asked_at: at(2),
    done_at: null,
    room: room(0),
  },
]
const dishes = [
  {
    id: 'd1',
    section: 'Mains',
    name: 'Jollof rice',
    price_minor: 450000,
    note: null,
    sold_out: false,
    sort_order: 0,
    archived_at: null,
  },
  {
    id: 'd2',
    section: 'Drinks',
    name: 'Chapman',
    price_minor: 250000,
    note: null,
    sold_out: false,
    sort_order: 1,
    archived_at: null,
  },
  {
    id: 'd3',
    section: 'Mains',
    name: 'Pepper soup',
    price_minor: 300000,
    note: null,
    sold_out: true,
    sort_order: 2,
    archived_at: null,
  },
  {
    id: 'd4',
    section: 'Mains',
    name: "Chef's special",
    price_minor: null,
    note: null,
    sold_out: false,
    sort_order: 3,
    archived_at: null,
  },
]
const hotel = newHotel()
const db = { requests: fresh(), served: [], staged: [], slow: 0 }
async function supabase(route) {
  const request = route.request()
  const url = new URL(request.url())
  if (url.pathname === '/rest/v1/concierge_requests') {
    let list = db.requests
    const stay = url.searchParams.get('stay_id')
    if (stay) list = list.filter((r) => `eq.${r.stay_id}` === stay)
    if (url.searchParams.get('done_at') === 'is.null') list = list.filter((r) => !r.done_at)
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: {
        'access-control-expose-headers': 'content-range',
        'content-range': `0-0/${list.length}`,
      },
      body: JSON.stringify(url.searchParams.get('limit') === '1' ? list.slice(0, 1) : list),
    })
  }
  if (url.pathname === '/rest/v1/dishes') return json(route, dishes)
  if (url.pathname === '/rest/v1/rpc/request_served') {
    if (db.slow) await new Promise((r) => setTimeout(r, db.slow))
    const body = request.postDataJSON()
    db.served.push(body)
    const r = db.requests.find((x) => x.id === body.p_request_id)
    if (r && !r.done_at) r.done_at = new Date().toISOString()
    return json(route, r?.done_at)
  }
  if (url.pathname === '/rest/v1/rpc/request_stage') {
    const body = request.postDataJSON()
    const r = db.requests.find((x) => x.id === body.p_request_id)
    if (r && (r.stage ?? 'new') !== 'ready') r.stage = body.p_stage
    db.staged.push(body)
    return json(route, r?.stage)
  }
  if (url.pathname === '/rest/v1/rpc/request_cant') {
    const body = request.postDataJSON()
    const r = db.requests.find((x) => x.id === body.p_request_id)
    r.cant = (r.cant ?? []).filter((d) => d !== body.p_dish)
    if (body.p_cant) r.cant.push(body.p_dish)
    return json(route, r.cant)
  }
  if (url.pathname === '/rest/v1/rpc/concierge_done') {
    const r = db.requests.find((x) => x.id === request.postDataJSON().p_request_id)
    if (r && !r.done_at) r.done_at = new Date().toISOString()
    return json(route, r?.done_at)
  }
  return hotel.answer(route)
}

const browser = await chromium.launch()
const errors = []
async function open(role, width = 390) {
  hotel.role = role
  const context = await browser.newContext({ viewport: { width, height: 844 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${site.base}/requests/`)
  await page.getByRole('heading', { level: 1 }).first().waitFor()
  return { context, page }
}
const card = (page) => page.locator('section[aria-label="Requests"]')

// ===== 1. Each job sees its own ==============================================
for (const [role, want] of [
  ['kitchen', ['Room service']],
  ['housekeeping', ['Fresh towels']],
  ['front_desk', ['Room service', 'Fresh towels', 'A taxi']],
]) {
  const { context, page } = await open(role)
  await card(page).getByText(want[0]).waitFor()
  const words = await card(page).innerText()
  const all = ['Room service', 'Fresh towels', 'A taxi']
  check(
    want.every((w) => words.includes(w)) &&
      all.filter((w) => !want.includes(w)).every((w) => !words.includes(w)),
    `${role} sees ${want.join(', ')} on Requests, and nothing of another job`,
  )
  check(words.includes(`Waiting (${want.length})`), `${role}'s list counts ${want.length}`)
  await context.close()
}
{
  const { context, page } = await open('bar')
  await card(page).getByText('No requests yet').waitFor()
  check(true, 'the bar has nothing, and is told so')
  await context.close()
}

// ===== 2. The kitchen sends room service onto the bill ========================
let { context, page } = await open('kitchen', 320)
await card(page)
  .getByRole('button', { name: /^Done: .*Room service/ })
  .click()
const win = asking(page)
await win.getByText('Jollof rice').waitFor()
const offered = await win.locator('ul[aria-label="Dishes sent"] li').allInnerTexts()
check(
  offered.length === 2 &&
    !offered.join().includes('Pepper soup') &&
    !offered.join().includes('Chef'),
  'only dishes with a price, not sold out, are offered',
)
check(
  (await win.innerText()).includes('Done, nothing to charge'),
  'nothing ticked: nothing to charge',
)
await win.getByRole('button', { name: 'One more Jollof rice' }).click()
await win.getByRole('button', { name: 'One more Jollof rice' }).click()
await win.getByRole('button', { name: 'One more Chapman' }).click()
check(
  (await win.innerText()).includes('₦11,500'),
  'the app adds it up: 2 Jollof and a Chapman, ₦11,500',
)
const box = await win.boundingBox()
check(box && box.x >= 0 && box.x + box.width <= 320, 'the window fits a 320 phone')
await page.screenshot({ path: `${SHOTS}/rj-1-serve-320.png` })
await win.getByRole('button', { name: 'Cancel' }).click()
check(db.served.length === 0, 'Cancel sends nothing')

await card(page)
  .getByRole('button', { name: /^Done: .*Room service/ })
  .click()
await win.getByRole('button', { name: 'One more Jollof rice' }).click()
await win.getByRole('button', { name: 'One more Jollof rice' }).click()
await win.getByRole('button', { name: 'One more Chapman' }).click()
db.slow = 400
const go = win.getByRole('button', { name: 'Done, put on the bill' })
await go.click()
await go.click({ force: true, timeout: 300 }).catch(() => {})
await page.waitForTimeout(800)
db.slow = 0
check(db.served.length === 1, `a double tap sends once (${db.served.length})`)
check(
  JSON.stringify(db.served[0]?.p_items) ===
    JSON.stringify([
      { dish: 'd1', qty: 2 },
      { dish: 'd2', qty: 1 },
    ]),
  'the dishes and counts are sent, never a price',
)
check(
  (await card(page).innerText()).includes('Nothing is waiting'),
  'nothing left for the kitchen, and it says so',
)
await context.close()

// ===== 3. The guest's window lists their requests ============================
;({ context, page } = await open('front_desk'))
await page.goto(`${site.base}/in-house/?stay=${stayIn(0)}`)
await page.getByRole('dialog').getByText('Requests and orders').waitFor()
const list = await page.getByRole('list', { name: 'Requests and orders' }).innerText()
check(
  list.includes('Room service') &&
    list.includes('Done') &&
    list.includes('A taxi') &&
    list.includes('Waiting'),
  'the guest window lists their requests, done and waiting',
)
check(!list.includes('Fresh towels'), 'and none of another room')
await page.screenshot({ path: `${SHOTS}/rj-2-guest-window-390.png`, fullPage: true })
await context.close()

// ===== 4. An order from the TV arrives complete ==============================
db.requests = [
  {
    id: 'r-menu',
    stay_id: stayIn(0),
    kind: 'room_service',
    choice: null,
    items: [
      { dish: 'd1', qty: 2, name: 'Jollof rice' },
      { dish: 'd2', qty: 1, name: 'Chapman' },
    ],
    stage: 'new',
    cant: [],
    asked_at: at(1),
    done_at: null,
    room: room(0),
  },
]
db.served = []
;({ context, page } = await open('kitchen', 320))
check(
  (await card(page).innerText()).includes('Room service: 2 × Jollof rice, Chapman') &&
    (await card(page).innerText()).includes('New'),
  'the list says what was ordered on the TV, and its stage',
)
await card(page)
  .getByRole('button', { name: /^Done: .*Room service/ })
  .click()
await asking(page).getByText('Jollof rice').waitFor()
const orderText = await asking(page).innerText()
check(
  orderText.includes('× 2') && orderText.includes('× 1'),
  'the order shows the counts the guest chose',
)
check(
  (await asking(page)
    .getByRole('button', { name: /^One (more|less)/ })
    .count()) === 0,
  'there is no way to change a count',
)
await page.screenshot({ path: `${SHOTS}/rj-3-tv-order-320.png` })
await asking(page).getByRole('button', { name: 'Start', exact: true }).click()
await asking(page).getByText('Order: In progress').waitFor()
await asking(page).getByRole('button', { name: 'Ready', exact: true }).click()
await asking(page).getByText('Order: Ready').waitFor()
check(
  db.requests[0].stage === 'ready' &&
    (await asking(page).getByRole('button', { name: 'Start', exact: true }).count()) === 0,
  'New, In progress, Ready go forward, and Start goes once passed',
)
await asking(page).getByRole('button', { name: 'Not available: Chapman' }).click()
await asking(page).getByRole('button', { name: 'Undo' }).waitFor()
check(
  JSON.stringify(db.requests[0].cant) === JSON.stringify(['d2']),
  'Chapman is marked Not available',
)
await asking(page).getByRole('button', { name: 'Served, put on the bill' }).click()
await page.waitForTimeout(600)
check(db.served.length === 1 && db.requests[0].done_at, 'Served sends once and the order is done')
await context.close()

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('request jobs')
