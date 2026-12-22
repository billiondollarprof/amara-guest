// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/phone-orders.mjs: a guest rings the kitchen, all the way through
 * (REVIEW B6, B8, B9; 20261222120000_department_orders.sql), with a stand-in
 * Supabase that answers as those functions do.
 *
 * Checks: the kitchen finds a guest by name, room or whole phone number; the
 * order window offers its own priced dishes only, adds them up, keeps what is
 * picked while searching, refuses an empty order, and a double tap sends one;
 * Cancel sends nothing; the order shows as waiting, and on Requests; served,
 * it is on the kitchen's bill; the kitchen is told the front desk collects
 * until the hotel allows it, then takes its own money, once; its receipt
 * holds its own sales and its own name; the front desk orders from either
 * menu and takes the bar's money alone; the tick on Menu, Departments saves,
 * and a refusal puts it back. Widths 320, 390 and 1280.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/phone-orders.mjs [folder for screenshots]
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
import { db, supabase as desk } from './in-house-db.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. The kitchen's and the bar's side of the stand-in ===================
const dish = (id, name, price_minor, department, extra = {}) => ({
  id,
  section: department === 'bar' ? 'Drinks' : 'Mains',
  name,
  price_minor,
  note: null,
  sold_out: false,
  sort_order: 0,
  archived_at: null,
  department,
  ...extra,
})
const dishes = [
  dish('d1', 'Jollof rice with fried plantain', 450000, 'kitchen'),
  dish('d2', 'Pounded yam and egusi', 600000, 'kitchen'),
  dish('d3', 'Suya', 350000, 'kitchen'),
  dish('d4', 'Club sandwich', 400000, 'kitchen'),
  dish('d5', 'Moi moi', 150000, 'kitchen'),
  dish('d6', 'Yam porridge', 380000, 'kitchen'),
  dish('d7', 'Caesar salad', 420000, 'kitchen'),
  dish('d8', 'Pepper soup', 300000, 'kitchen', { sold_out: true }),
  dish('d9', "Chef's special", null, 'kitchen'),
  dish('b1', 'Chapman', 250000, 'bar'),
]
const k = {
  requests: [],
  orders: 0,
  pays: 0,
  slow: 0,
  refuseTick: false,
  departments: [
    { job: 'kitchen', name: 'Kitchen', dial: '5', takes_payment: false },
    { job: 'bar', name: 'Lounge', dial: null, takes_payment: false },
  ],
}
const sum = (rows) => rows.reduce((n, r) => n + r.amount_minor, 0)
const money = (stay, job) => {
  const charges = db.charges.filter((c) => c.stay_id === stay && c.area === job)
  const payments = db.payments.filter((p) => p.stay_id === stay && p.area === job)
  return { charges, payments, sold: sum(charges), owed: Math.max(0, sum(charges) - sum(payments)) }
}
const roomOf = (s) => db.rooms.find((r) => r.id === s.room_id).number

async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const path = url.pathname
  const body = req.postDataJSON?.() ?? null
  const seesGuests = ['front_desk', 'admin'].includes(db.role)
  if (path === '/rest/v1/dishes') return json(route, dishes)
  if (path === '/rest/v1/departments') return json(route, k.departments)
  if (path === '/rest/v1/concierge_requests') {
    const stay = url.searchParams.get('stay_id')
    return json(
      route,
      k.requests.filter(
        (r) =>
          (!stay || stay === `eq.${r.stay_id}`) &&
          (url.searchParams.get('done_at') !== 'is.null' || !r.done_at),
      ),
    )
  }
  if (path === '/rest/v1/rpc/department_guests') {
    const words = body.p_search.trim().toLowerCase()
    const digits = words.replace(/\D/g, '').replace(/^0+/, '')
    return json(
      route,
      db.stays
        .filter(
          (s) =>
            !words ||
            s.guest.name.toLowerCase().includes(words) ||
            roomOf(s).includes(words) ||
            (digits.length >= 7 && (s.guest.phone ?? '').endsWith(digits)),
        )
        .map((s) => {
          const m = money(s.id, body.p_job)
          return {
            stay_id: s.id,
            room: roomOf(s),
            guest: s.guest.name,
            sold_minor: m.sold,
            owed_minor: m.owed,
          }
        }),
    )
  }
  if (path === '/rest/v1/rpc/department_bill') {
    const s = db.stays.find((x) => x.id === body.p_stay_id)
    const m = money(s.id, body.p_job)
    return json(route, {
      room: roomOf(s),
      guest: s.guest.name,
      sold_minor: m.sold,
      paid_minor: sum(m.payments),
      owed_minor: m.owed,
      takes_payment: k.departments.find((d) => d.job === body.p_job).takes_payment,
      charges: m.charges,
      payments: m.payments,
    })
  }
  if (path === '/rest/v1/rpc/phone_order') {
    if (k.slow) await new Promise((r) => setTimeout(r, k.slow))
    k.orders++
    k.sent = body
    const s = db.stays.find((x) => x.id === body.p_stay_id)
    k.requests.unshift({
      id: `r-${k.orders}`,
      stay_id: s.id,
      kind: body.p_job === 'bar' ? 'bar_service' : 'room_service',
      choice: null,
      items: body.p_items.map((i) => ({ ...i, name: dishes.find((d) => d.id === i.dish).name })),
      stage: 'new',
      cant: [],
      asked_at: new Date().toISOString(),
      done_at: null,
      room: { number: roomOf(s), name: null },
    })
    return json(route, `r-${k.orders}`)
  }
  if (path === '/rest/v1/rpc/request_served') {
    const r = k.requests.find((x) => x.id === body.p_request_id)
    r.done_at = new Date().toISOString()
    for (const i of r.items) {
      const d = dishes.find((x) => x.id === i.dish)
      db.charges.push({
        id: `c-${i.dish}-${r.id}`,
        stay_id: r.stay_id,
        what: i.qty > 1 ? `${i.qty} × ${d.name}` : d.name,
        area: d.department,
        amount_minor: d.price_minor * i.qty,
        added_at: r.done_at,
        archived_at: null,
      })
    }
    return json(route, r.done_at)
  }
  if (path === '/rest/v1/rpc/pay_department') {
    if (k.slow) await new Promise((r) => setTimeout(r, k.slow))
    k.pays++
    if (body.p_amount_minor > money(body.p_stay_id, body.p_job).owed)
      return json(route, { code: '22023', message: 'too_much' }, 400)
    db.payments.push({
      id: `pd-${k.pays}`,
      stay_id: body.p_stay_id,
      amount_minor: body.p_amount_minor,
      method: body.p_method,
      purpose: 'room',
      area: body.p_job,
      note: null,
      taken_at: new Date().toISOString(),
    })
    return json(route, `pd-${k.pays}`)
  }
  if (path === '/rest/v1/rpc/set_department_pays') {
    if (k.refuseTick) return json(route, { message: 'Failed to fetch' }, 500)
    k.departments.find((d) => d.job === body.p_job).takes_payment = body.p_on
    return json(route, null)
  }
  // RLS: a department never reads guests, stays, bills or payments whole.
  if (!seesGuests && /\/(stays|guests|payments|stay_charges)$/.test(path)) return json(route, [])
  return desk(route)
}

const browser = await chromium.launch()
const errors = []
async function open(role, where, width = 390) {
  db.role = role
  const context = await browser.newContext({ viewport: { width, height: 844 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.print = () => {}
  })
  await page.goto(`${site.base}${where}`)
  await page.getByRole('heading', { level: 1 }).first().waitFor()
  return { context, page }
}
const list = (page) => page.locator('section[aria-label="Guests in house"] ul')
const row = (page, name) => list(page).getByRole('button', { name: new RegExp(name) })
const win = (page) => page.getByRole('dialog')
// Asked afresh each time: section 7 is another person's screen.
const menu = () => asking(page).getByRole('list', { name: 'The menu' })
const send = () => asking(page).getByRole('button', { name: 'Send the order' })
const rowsAre = (page, n) =>
  page.waitForFunction(
    (want) =>
      document.querySelectorAll('section[aria-label="Guests in house"] ul button').length === want,
    n,
  )

// ===== 2. The kitchen finds the guest ========================================
let { context, page } = await open('kitchen', '/in-house/')
await rowsAre(page, 3)
const find = page.getByLabel('Find a guest')
for (const [typed, who] of [
  ['chi', 'Chi Test'],
  ['102', 'Bo Test'],
  ['0803 000 0001', 'Ada Test'],
]) {
  await find.fill('')
  await rowsAre(page, 3)
  await find.fill(typed)
  await rowsAre(page, 1)
  check((await row(page, who).count()) === 1, `“${typed}” finds ${who}`)
}
await find.fill('nobody')
await page.getByText('Nobody in house matches “nobody”.').waitFor()
await find.fill('')
await rowsAre(page, 3)
await page.screenshot({ path: `${SHOTS}/po-1-kitchen-list-390.png`, fullPage: true })

// ===== 3. The order ==========================================================
await row(page, 'Ada Test').click()
await win(page).getByText('Nothing yet. What you serve shows here.').waitFor()
await win(page).getByRole('button', { name: 'Take an order' }).click()
await menu().waitFor()
const offered = await menu().innerText()
check(
  (await menu().getByRole('listitem').count()) === 7 &&
    !/Chapman|Pepper soup|Chef/.test(offered) &&
    (await asking(page).getByRole('group', { name: 'Which menu' }).count()) === 0,
  "only the kitchen's own dishes, with a price and not sold out",
)
await send().click()
check(
  (await asking(page).getByRole('alert').innerText()).includes('at least one') && !k.orders,
  'an empty order is refused in words',
)
await menu().getByRole('button', { name: 'One more Suya' }).click()
await asking(page).getByLabel('Find a dish').fill('jol')
await menu().getByRole('button', { name: 'One more Jollof' }).click()
await menu().getByRole('button', { name: 'One more Jollof' }).click()
const soFar = await asking(page).innerText()
check(
  soFar.replaceAll('\u00a0', ' ').includes('2 × Jollof rice with fried plantain, 1 × Suya') &&
    soFar.includes('₦12,500'),
  'what is picked still shows while searching, and adds up to ₦12,500',
)
await page.screenshot({ path: `${SHOTS}/po-2-order-390.png` })
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!k.orders, 'Cancel sends nothing')
await win(page).getByRole('button', { name: 'Take an order' }).click()
await menu().getByRole('button', { name: 'One more Jollof' }).click()
await menu().getByRole('button', { name: 'One more Jollof' }).click()
k.slow = 400
await send().click()
await send()
  .click({ force: true, timeout: 300 })
  .catch(() => {})
await win(page).getByText('Order sent to the Kitchen.').waitFor()
k.slow = 0
check(
  k.orders === 1 && JSON.stringify(k.sent.p_items) === '[{"dish":"d1","qty":2}]',
  'a double tap sends one order, with dishes and counts and never a price',
)
const orders = win(page).getByRole('list', { name: 'Orders' })
await orders.waitFor()
check((await orders.innerText()).includes('Waiting'), 'the order shows as waiting on the guest')

// ===== 4. Served, on the bill, and who collects ==============================
await win(page).getByRole('button', { name: 'Close' }).click()
await page
  .getByRole('navigation', { name: 'Screens' })
  .getByRole('link', { name: 'Requests' })
  .click()
await page.getByRole('button', { name: /^Done: Room 101/ }).click()
await asking(page).getByRole('button', { name: 'Served, put on the bill' }).click()
await page.getByText('Nothing is waiting. Well done.').waitFor()
await page
  .getByRole('navigation', { name: 'Screens' })
  .getByRole('link', { name: 'In house' })
  .click()
await row(page, 'Ada Test').getByText('₦9,000 to pay').first().waitFor({ state: 'attached' })
await row(page, 'Ada Test').click()
await win(page).getByText('The front desk collects this.').waitFor()
const served = await win(page).innerText()
check(
  served.includes('2 × Jollof rice with fried plantain') &&
    served.includes('₦9,000') &&
    !served.includes('120,000') &&
    !served.includes('+234'),
  'served, it is on the kitchen’s bill, with nothing of the room or the phone',
)
check(
  (await win(page).getByRole('button', { name: 'Take a payment' }).count()) === 0,
  'the kitchen has no Take a payment until the hotel allows it',
)
await page.screenshot({ path: `${SHOTS}/po-3-kitchen-guest-390.png` })
await context.close()

// ===== 5. Admin allows it, under Menu, Departments ===========================
;({ context, page } = await open('admin', '/menu/'))
const kitchen = page.getByRole('form', { name: 'The kitchen' })
const tick = kitchen.getByLabel('Takes payment for what it sells')
await tick.waitFor()
check(!(await tick.isChecked()), 'it starts off')
check(
  (await page.getByRole('region', { name: 'Departments' }).innerText()).includes(
    'through the front desk is cleaner',
  ),
  'the advice sits beside it',
)
k.refuseTick = true
await tick.click()
await kitchen.getByRole('alert').waitFor()
check(!(await tick.isChecked()), 'a tick that did not save is not shown as saved')
k.refuseTick = false
await tick.click()
await page.waitForFunction(() => document.querySelector('form input[type=checkbox]').checked)
await page.screenshot({ path: `${SHOTS}/po-4-departments-390.png`, fullPage: true })
await page.reload()
await tick.waitFor()
check(
  (await tick.isChecked()) &&
    !(await page.getByRole('form', { name: 'The bar' }).getByRole('checkbox').isChecked()),
  'after a refresh the kitchen is on and the bar is still off',
)
await context.close()

// ===== 6. The kitchen takes its own money, and gives its own receipt =========
;({ context, page } = await open('kitchen', '/in-house/'))
await row(page, 'Ada Test').click()
await win(page).getByRole('button', { name: 'Take a payment' }).click()
check(
  (await win(page)
    .getByLabel(/Amount/)
    .inputValue()) === '9000' &&
    (await win(page).getByRole('button', { name: 'The bill' }).count()) === 0,
  'it starts at what the kitchen is owed, and offers nothing else to pay for',
)
await win(page)
  .getByLabel(/Amount/)
  .fill('20000')
await win(page).getByRole('button', { name: 'Cash' }).click()
await win(page).getByRole('button', { name: 'Record payment' }).click()
await asking(page).getByRole('button', { name: 'Take it', exact: true }).click()
await asking(page).getByText('That is more than is owed for it.').waitFor()
check(db.payments.length === 0, 'more than it is owed is refused in words')
await asking(page).getByRole('button', { name: 'Cancel' }).click()
await win(page)
  .getByLabel(/Amount/)
  .fill('9000')
await win(page).getByRole('button', { name: 'Record payment' }).click()
k.slow = 400
const takeIt = asking(page).getByRole('button', { name: 'Take it', exact: true })
await takeIt.click()
await takeIt.click({ force: true, timeout: 300 }).catch(() => {})
await win(page).getByText('Paid in full').waitFor()
k.slow = 0
check(db.payments.length === 1, 'a double tap takes it once')
await win(page).getByRole('status').getByRole('button', { name: 'Receipt' }).click()
const sheet = await asking(page).locator('article').first().innerText()
check(
  sheet.includes('Kitchen') &&
    sheet.includes('2 × Jollof rice with fried plantain') &&
    sheet.includes('Paid in full') &&
    !sheet.includes('Room, ') &&
    !sheet.includes('+234'),
  'the receipt is the kitchen’s own sale, with its name on it',
)
await page.screenshot({ path: `${SHOTS}/po-5-kitchen-receipt-390.png` })
await asking(page).getByRole('button', { name: 'Close' }).click()
await context.close()

// ===== 7. The front desk: either menu, and the bar's money alone =============
;({ context, page } = await open('front_desk', '/in-house/?stay=s-ada', 1280))
await win(page).getByRole('button', { name: 'Take an order' }).click()
await asking(page).getByRole('button', { name: 'Bar', exact: true }).click()
await menu().getByRole('button', { name: 'One more Chapman' }).click()
await page.screenshot({ path: `${SHOTS}/po-6-desk-order-1280.png` })
await send().click()
await win(page).getByText('Order sent to the Bar.').waitFor()
const seen = await win(page).evaluate((w) => {
  const said = [...w.querySelectorAll('[role=status]')].at(-1).getBoundingClientRect()
  const at = document.elementFromPoint(said.left + 20, said.top + said.height / 2)
  return !!at?.closest('[role=status]')
})
check(seen, 'what was just sent is said in sight, not under the buttons')
check(k.sent.p_job === 'bar', 'the front desk may order from the bar’s menu')
await page.screenshot({ path: `${SHOTS}/po-7-desk-guest-1280.png` })
db.charges.push({
  id: 'c-chap',
  stay_id: 's-ada',
  what: 'Chapman',
  area: 'bar',
  amount_minor: 250000,
  added_at: new Date().toISOString(),
  archived_at: null,
})
await page.reload()
await win(page).getByRole('button', { name: 'Take a payment' }).click()
check(
  (await win(page).getByRole('button', { name: 'Kitchen only' }).count()) === 0,
  'the kitchen, already paid, is not offered',
)
await win(page).getByRole('button', { name: 'Bar only' }).click()
await win(page).getByRole('button', { name: 'Cash' }).click()
await win(page).getByRole('button', { name: 'Record payment' }).click()
check((await asking(page).innerText()).includes('paid to the Bar'), 'it says who it is for')
await asking(page).getByRole('button', { name: 'Take it', exact: true }).click()
await win(page).getByText('₦2,500 by cash recorded.').waitFor()
check(
  db.payments.at(-1).area === 'bar' && db.payments.at(-1).amount_minor === 250000,
  'the bar’s money is taken for the bar',
)
await win(page).getByText('₦240,000', { exact: true }).nth(1).waitFor()
check(true, 'and the whole bill is back to the room alone')
await context.close()

// ===== 8. Widths =============================================================
for (const width of [320, 390, 1280]) {
  ;({ context, page } = await open('kitchen', '/in-house/', width))
  await row(page, 'Ada Test').click()
  await win(page).getByRole('button', { name: 'Take an order' }).click()
  await menu().waitFor()
  const box = await asking(page).boundingBox()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(
    wide <= width && box.x >= 0 && box.x + box.width <= width && box.y >= 0,
    `everything fits at ${width}`,
  )
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('phone order')
