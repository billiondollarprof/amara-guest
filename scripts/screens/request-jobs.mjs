// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/request-jobs.mjs: each request lands with the job that does it, and the kitchen's room service goes on the bill (HOTEL-OPS.md
 * item 3, 20261216130000_request_jobs.sql), as the people who use it.
 *
 * Checks: the kitchen sees room service only, housekeeping towels only, the
 * front desk everything, the bar nothing. An order that came with no dishes
 * says to call the room, and never shows the menu with everything at 0; the
 * order taken joins the list with its dishes, once on a double tap, and the
 * empty request is finished with nothing on the bill; They want nothing
 * closes it. An order from the TV's menu opens as its dishes, whose counts nobody
 * changes;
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
const db = { requests: fresh(), served: [], staged: [], phoned: [], slow: 0 }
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
    if (db.lost) return json(route, { message: 'x' }, 500)
    const body = request.postDataJSON()
    db.served.push(body)
    const r = db.requests.find((x) => x.id === body.p_request_id)
    if (r && !r.done_at) r.done_at = new Date().toISOString()
    return json(route, r?.done_at)
  }
  if (url.pathname === '/rest/v1/rpc/phone_order') {
    if (db.slow) await new Promise((r) => setTimeout(r, db.slow))
    const body = request.postDataJSON()
    db.phoned.push(body)
    db.requests.unshift({
      id: `r-phone-${db.phoned.length}`,
      stay_id: body.p_stay_id,
      kind: 'room_service',
      choice: null,
      items: body.p_items.map((i) => ({ ...i, name: dishes.find((d) => d.id === i.dish).name })),
      stage: 'new',
      cant: [],
      asked_at: new Date().toISOString(),
      done_at: null,
      room: room(0),
    })
    return json(route, `r-phone-${db.phoned.length}`)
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

// ===== 2. An order with no dishes: call the room, then take it ================
let { context, page } = await open('kitchen', 320)
const openIt = () =>
  card(page)
    .getByRole('button', { name: /^Open: .*Room service/ })
    .click()
check((await card(page).innerText()).includes('Call the room'), 'the list says to call the room')
await openIt()
const win = asking(page)
await win.getByText('Call the room, then take the order.').waitFor()
check(
  (await win.innerText()).includes(`Room ${rooms[0].number} wants to order`) &&
    (await win.getByRole('button', { name: /^One more/ }).count()) === 0,
  'it says who wants to order, with no menu of dishes at 0',
)
const box = await win.boundingBox()
check(box && box.x >= 0 && box.x + box.width <= 320, 'the window fits a 320 phone')
await page.screenshot({ path: `${SHOTS}/rj-1-call-320.png` })
await win.getByRole('button', { name: 'Cancel' }).click()
check((await win.count()) === 0 && db.served.length === 0, 'Cancel leaves the request waiting')
await openIt()
await win.getByRole('button', { name: 'Take the order' }).click()
await win.getByText('Jollof rice').waitFor()
const offered = await win.locator('ul[aria-label="The menu"] li').allInnerTexts()
check(
  offered.length === 2 &&
    !offered.join().includes('Pepper soup') &&
    !offered.join().includes('Chef'),
  'only dishes with a price, not sold out, are offered',
)
await win.getByRole('button', { name: 'One more Jollof rice' }).click()
await win.getByRole('button', { name: 'One more Jollof rice' }).click()
await win.getByRole('button', { name: 'One more Chapman' }).click()
check(
  (await win.innerText()).includes('₦11,500'),
  'the app adds it up: 2 Jollof and a Chapman, ₦11,500',
)
await win.getByRole('button', { name: 'Cancel' }).click()
await win.getByText('Call the room, then take the order.').waitFor()
check(
  db.phoned.length === 0 && db.served.length === 0,
  'Cancel sends nothing, and goes back a step',
)
await win.getByRole('button', { name: 'Take the order' }).click()
await win.getByRole('button', { name: 'One more Jollof rice' }).click()
await win.getByRole('button', { name: 'One more Jollof rice' }).click()
await win.getByRole('button', { name: 'One more Chapman' }).click()
db.slow = 400
db.lost = true
const go = win.getByRole('button', { name: 'Send the order' })
await go.click()
await go.click({ force: true, timeout: 300 }).catch(() => {})
// The order went but the empty request did not close: said, and closed again.
await win.getByRole('alert').waitFor()
check(
  db.phoned.length === 1 && (await win.innerText()).includes('Order sent'),
  `a double tap sends once (${db.phoned.length}), and it says the order is sent`,
)
db.slow = 0
db.lost = false
await win.getByRole('button', { name: 'Close the request' }).click()
await win.waitFor({ state: 'detached' })
check(
  JSON.stringify(db.phoned[0]) ===
    JSON.stringify({
      p_stay_id: stayIn(0),
      p_job: 'kitchen',
      p_items: [
        { dish: 'd1', qty: 2 },
        { dish: 'd2', qty: 1 },
      ],
    }),
  'the dishes and counts are sent for that guest, never a price',
)
await card(page).getByText('Room service: 2 × Jollof rice, Chapman').waitFor()
check(
  (await card(page).innerText()).includes('Waiting (1)') &&
    db.served.length === 1 &&
    db.served[0].p_request_id === 'r-food' &&
    db.served[0].p_items.length === 0,
  'the order is on the list with its dishes, and the empty request is gone, nothing charged twice',
)
await context.close()

// They want nothing closes it, with nothing on the bill.
db.requests = fresh()
db.served = []
;({ context, page } = await open('kitchen'))
await card(page)
  .getByRole('button', { name: /^Open: .*Room service/ })
  .click()
await asking(page).getByRole('button', { name: 'They want nothing, close it' }).click()
await card(page).getByText('Nothing is waiting').waitFor()
check(
  db.served.length === 1 && db.served[0].p_items.length === 0 && db.phoned.length === 1,
  'They want nothing finishes the request with no order and no charge',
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
  .getByRole('button', { name: /^Open: .*Room service/ })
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
