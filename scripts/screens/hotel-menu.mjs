// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/hotel-menu.mjs: a hotel's Menu screen, with a menu for each
 * department (BOOKINGS-AND-BILLS.md section 9), as a made up hotel, The
 * Palm Court.
 *
 * Checks: the Menu shows a tab for the Kitchen and the Bar, each with only
 * its own dishes; a dish added on the Bar's tab starts in Drinks, is sold
 * by the Bar, and is sent as the Bar's; Find a dish narrows the list as
 * you type and points to the other department's menu; the Departments panel renames the
 * Bar and gives it a number, refuses an empty name and a number with
 * letters (sending nothing), a double tap saves once, the tab takes the new
 * name, and it is still there after a refresh; front desk sees the names
 * and numbers but cannot change them; nothing is wider than the screen from
 * 320 to 1920.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/hotel-menu.mjs [folder for shots]
 */
import {
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
  SUPA,
  USER,
  wrongRows,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. The hotel, and a stand-in Supabase for it ==========================
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const VENUE = {
  id: id(700),
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  wifi_name: null,
  wifi_password: null,
  breakfast_from: null,
  breakfast_to: null,
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
  booking_payment: 'none',
}
const dish = (n, section, name, price, department) => ({
  id: id(n),
  venue_id: VENUE.id,
  section,
  name,
  price_minor: price,
  note: null,
  sold_out: false,
  sort_order: n,
  archived_at: null,
  department,
})
const db = {
  role: 'admin',
  dishes: [
    dish(10, 'Mains', 'Jollof rice and chicken', 450000, 'kitchen'),
    dish(11, 'Soups', 'Pepper soup', 380000, 'kitchen'),
    dish(12, 'Drinks', 'Chapman', 250000, 'bar'),
  ],
  departments: [
    { job: 'bar', name: 'Bar', dial: null },
    { job: 'kitchen', name: 'Kitchen', dial: '5' },
  ],
  sent: [],
  slow: 0,
}
let next = 100

async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postData() ? JSON.parse(req.postData()) : null
  const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
  if (body) db.sent.push({ path, body })
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: db.role, venue: VENUE }])
  if (path === '/rest/v1/departments') return json(route, db.departments)
  if (path === '/rest/v1/rpc/set_department') {
    if (db.slow) await new Promise((r) => setTimeout(r, db.slow))
    const one = db.departments.find((d) => d.job === body.p_job)
    one.name = body.p_name
    one.dial = body.p_dial || null
    return json(route, null)
  }
  if (path === '/rest/v1/dishes' && req.method() === 'GET') return json(route, db.dishes)
  if (path === '/rest/v1/dishes' && req.method() === 'POST') {
    const made = dish(next++, body.section, body.name, body.price_minor, body.department)
    db.dishes.push(made)
    return json(route, single ? made : [made])
  }
  if (path.startsWith('/rest/v1/rpc/')) return json(route, [])
  if (path.startsWith('/rest/v1/')) return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

const browser = await chromium.launch()
const errors = []
async function open(width = 390) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${site.base}/menu/`)
  await page.getByRole('tablist', { name: 'Menus' }).waitFor()
  return { context, page }
}
const tabs = (page) => page.getByRole('tab').allInnerTexts()
const menuList = (page) => page.getByRole('region', { name: 'Your menu' })
const sent = (path) => db.sent.filter((s) => s.path === path)

// ===== 2. A menu for each department =========================================
let { context, page } = await open()
check(
  (await tabs(page)).join(',') === 'Kitchen,Bar',
  `a tab for each department, the kitchen first (${await tabs(page)})`,
)
let words = await menuList(page).innerText()
check(
  /Kitchen menu \(2\)/.test(words) && /Pepper soup/.test(words) && !/Chapman/.test(words),
  "the kitchen's tab shows only the kitchen's dishes",
)
await page.screenshot({ path: `${SHOTS}/hm1-kitchen-390.png`, fullPage: true })
await page.getByRole('tab', { name: 'Bar' }).click()
words = await menuList(page).innerText()
check(
  /Bar menu \(1\)/.test(words) && /Chapman/.test(words) && !/Jollof/.test(words),
  "the bar's tab shows only the bar's drinks",
)
check(
  (await page.getByRole('tab', { name: 'Bar' }).getAttribute('aria-selected')) === 'true',
  'the bar tab says it is the one open',
)

// ===== 3. Adding a drink on the bar's tab ====================================
const add = page.locator('form', { has: page.getByRole('heading', { name: 'Add a dish' }) })
check(
  (await add.getByRole('button', { name: 'Bar', exact: true }).getAttribute('aria-pressed')) ===
    'true',
  'a dish added here is sold by the bar',
)
await add.getByLabel('Dish').fill('Palm Sunset')
await add.getByLabel(/Price/).fill('6000')
await add.getByRole('button', { name: 'Add the dish' }).click()
await add.getByRole('status').waitFor()
const posted = sent('/rest/v1/dishes').at(-1)?.body
check(
  posted?.department === 'bar' && posted?.section === 'Drinks' && posted?.price_minor === 600000,
  `it is sent as the bar's, in Drinks (${JSON.stringify(posted)})`,
)
check(/Bar menu \(2\)/.test(await menuList(page).innerText()), 'and shows on the bar menu')
await page.getByRole('tab', { name: 'Kitchen' }).click()
check(!/Palm Sunset/.test(await menuList(page).innerText()), 'and not on the kitchen menu')

// ===== 3b. Find a dish, as you type =========================================
const find = page.getByLabel('Find a dish')
await find.fill('pep')
words = await menuList(page).innerText()
check(
  /Pepper soup/.test(words) && !/Jollof/.test(words),
  '"pep" narrows the kitchen to Pepper soup',
)
await find.fill('chap')
words = await menuList(page).innerText()
check(
  /Nothing here matches “chap”/.test(words),
  'a drink looked for on the kitchen says nothing here matches',
)
await page.getByRole('button', { name: '1 on the Bar menu' }).click()
words = await menuList(page).innerText()
check(
  (await page.getByRole('tab', { name: 'Bar' }).getAttribute('aria-selected')) === 'true' &&
    /Chapman/.test(words) &&
    !/Palm Sunset/.test(words),
  'and points to the bar, which opens on Chapman alone',
)
await page.screenshot({ path: `${SHOTS}/hm4-find-390.png`, fullPage: true })
await find.fill('')
check(/Palm Sunset/.test(await menuList(page).innerText()), 'cleared, the whole menu is back')
await page.getByRole('tab', { name: 'Kitchen' }).click()

// ===== 3c. Nothing matches: what is close, by kind (section 11) ==============
const closeList = page.getByRole('list', { name: 'Close to what you typed' })
await find.fill('ofada rice')
words = await menuList(page).innerText()
check(
  /“ofada rice” is not on the menu, but you might be looking for one of these\./.test(words) &&
    (await closeList.innerText()).includes('Jollof rice and chicken'),
  'ofada rice: not on the menu, but Jollof rice and chicken is offered',
)
await closeList.getByRole('button', { name: /Jollof rice and chicken/ }).click()
await page.getByRole('dialog').waitFor()
check(true, 'tapping it opens the dish')
await page.keyboard.press('Escape')
await page.getByRole('dialog').waitFor({ state: 'detached' })
await find.fill('native soup')
check(
  (await closeList.innerText()).includes('Pepper soup'),
  'native soup offers Pepper soup, with no word in common but soup',
)
await find.fill('margarita')
const offered = await closeList.innerText()
check(
  /Chapman/.test(offered) && /On the Bar menu/.test(offered),
  `a cocktail asked for on the kitchen offers the bar's Chapman (${offered.split('\n').join(' / ')})`,
)
await page.screenshot({ path: `${SHOTS}/hm4b-close-390.png`, fullPage: true })
await closeList.getByRole('button', { name: /Chapman/ }).click()
words = await menuList(page).innerText()
check(
  (await page.getByRole('tab', { name: 'Bar' }).getAttribute('aria-selected')) === 'true' &&
    /Chapman/.test(words) &&
    (await find.inputValue()) === 'Chapman',
  'and opens the bar with Chapman at the top',
)
await find.fill('xyzzy')
check(
  /Nothing here matches “xyzzy”/.test(await menuList(page).innerText()) &&
    (await closeList.count()) === 0,
  'a word nobody knows offers nothing, and says so',
)
await find.fill('')
await page.getByRole('tab', { name: 'Kitchen' }).click()

// ===== 4. Naming the bar, and its number =====================================
const bar = page.getByRole('form', { name: 'The bar' })
const before = sent('/rest/v1/rpc/set_department').length
await bar.getByLabel('Name').fill('   ')
await bar.getByRole('button', { name: 'Save' }).click()
check(
  (await bar.getByRole('alert').innerText()) === 'Please give it a name, up to 30 letters.',
  'an empty name is refused in plain words',
)
await bar.getByLabel('Name').fill('Pool Bar')
await bar.getByLabel('Number to dial').fill('3a')
check((await bar.getByRole('alert').count()) === 0, 'typing again clears the warning')
await bar.getByRole('button', { name: 'Save' }).click()
check(
  (await bar.getByRole('alert').innerText()) === 'The number to dial is digits only, up to 8.',
  'a number with a letter is refused',
)
check(sent('/rest/v1/rpc/set_department').length === before, 'neither refusal sent anything')
await bar.getByLabel('Number to dial').fill('3')
db.slow = 400
await bar.getByRole('button', { name: 'Save' }).dblclick()
await bar.getByRole('status').waitFor()
db.slow = 0
const saves = sent('/rest/v1/rpc/set_department').slice(before)
check(saves.length === 1, `a double tap saves once (${saves.length})`)
check(
  JSON.stringify(saves[0]?.body) ===
    JSON.stringify({ p_venue_id: VENUE.id, p_job: 'bar', p_name: 'Pool Bar', p_dial: '3' }),
  `it sends the name and number (${JSON.stringify(saves[0]?.body)})`,
)
check((await tabs(page)).join(',') === 'Kitchen,Pool Bar', 'the tab takes the new name')
check((await bar.getByRole('button', { name: 'Save' }).count()) === 0, 'saved, Save goes away')
const rows = await wrongRows(page)
check(rows.length === 0, `every row of choices fits on one line (${rows.join(' | ')})`)
await page.screenshot({ path: `${SHOTS}/hm2-departments-390.png`, fullPage: true })
await page.reload()
await page.getByRole('tablist', { name: 'Menus' }).waitFor()
check(
  (await page.getByRole('form', { name: 'The bar' }).getByLabel('Number to dial').inputValue()) ===
    '3' && (await tabs(page)).join(',') === 'Kitchen,Pool Bar',
  'after a refresh it is still Pool Bar, dial 3',
)
await context.close()

// ===== 5. Front desk sees, but does not change ===============================
db.role = 'front_desk'
;({ context, page } = await open())
const fd = page.getByRole('region', { name: 'Departments' })
check(
  (await fd.getByRole('textbox', { disabled: true }).count()) === 4 &&
    (await fd.getByRole('button', { name: 'Save' }).count()) === 0 &&
    (await fd.innerText()).includes('Only someone with admin access can change these.'),
  'front desk sees the names and numbers, read only',
)
check(
  (await page.getByRole('heading', { name: 'Add a dish' }).count()) === 0,
  'and cannot add a dish',
)
await context.close()
db.role = 'admin'

// ===== 6. Widths =============================================================
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  ;({ context, page } = await open(width))
  await page.waitForTimeout(150)
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  const tabBox = await page.getByRole('tablist', { name: 'Menus' }).boundingBox()
  check(tabBox && tabBox.x + tabBox.width <= width, `the tabs fit at ${width}`)
  if (width === 1280) await page.screenshot({ path: `${SHOTS}/hm3-menu-1280.png`, fullPage: true })
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('hotel menu')
