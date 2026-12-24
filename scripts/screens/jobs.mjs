// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/jobs.mjs: what each job sees and may do (BUILD A.1), in a real
 * browser with a stand-in Supabase that answers the way RLS does.
 *
 * Checks: a supervisor without admin access sees Check-Ins and In house
 * but cannot open a room to check in, and a guest's window has no Check
 * out, no Take a payment and no extend; Home says Check-Ins, not Check a
 * guest in; the menu says Supervisor. Kitchen sees Home, Requests, In house
 * (its own, with no phone or room price) and Menu, no guest tiles or counts,
 * and a typed /check-ins/ goes Home. Front desk still checks in. Widths 320 and 1280.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/jobs.mjs [folder for screenshots]
 */
import {
  SUPA,
  USER,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
  HOME_HEADING,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. A stand-in database ================================================
const VENUE = {
  id: '00000000-0000-0000-0000-0000000000b1',
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  wifi_name: null,
  wifi_password: null,
  breakfast_from: null,
  breakfast_to: null,
  lunch_from: null,
  lunch_to: null,
  dinner_from: null,
  dinner_to: null,
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const room = (n) => ({
  id: `room-${n}`,
  number: String(n),
  floor: '1',
  name: null,
  room_type_id: 't-suite',
  archived_at: null,
})
const SUITE = {
  id: 't-suite',
  name: 'Suite',
  price_minor: 12000000,
  sort_order: 0,
  archived_at: null,
}
const STAY = {
  id: 's-ada',
  room_id: 'room-101',
  visit_number: 1,
  checked_in_at: new Date(Date.now() - 86_400_000).toISOString(),
  expected_checkout: null,
  night_price_minor: 12000000,
  checked_out_at: null,
  guest: { name: 'Ada Test', phone: '+2348030000001', gold_since: null },
}
const who = { role: 'supervisor', admin: false }
const seesGuests = () => ['admin', 'manager', 'supervisor', 'front_desk'].includes(who.role)
const writes = []

async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members')
    return json(route, [{ role: who.role, admin_access: who.admin, venue: VENUE }])
  if (path === '/rest/v1/rooms') return json(route, [room(101), room(102)])
  if (path === '/rest/v1/room_types') return json(route, [SUITE])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, [])
  if (path === '/rest/v1/venue_photos') return json(route, [])
  // Joining any waiting invite is read, not a change (BUILD A.2).
  if (path === '/rest/v1/rpc/team_accept') return json(route, 0)
  // Any member reads what a booking has paid (booking_states, is_member).
  if (path === '/rest/v1/rpc/booking_states') return json(route, [])
  // Home's Arrivals chart only reads counts (guest_arrivals, sees_guests).
  if (path === '/rest/v1/rpc/guest_arrivals') return json(route, [])
  // The kitchen's own In house (20261222120000): read, never a change.
  if (path === '/rest/v1/departments') return json(route, [])
  if (path === '/rest/v1/rpc/department_guests')
    return json(route, [
      { stay_id: STAY.id, room: '101', guest: 'Ada Test', sold_minor: 0, owed_minor: 0 },
    ])
  // RLS: only the jobs that deal with guests read them.
  if (
    [
      '/rest/v1/stays',
      '/rest/v1/guests',
      '/rest/v1/payments',
      '/rest/v1/stay_charges',
      '/rest/v1/bookings',
    ].includes(path)
  )
    return json(route, seesGuests() && path === '/rest/v1/stays' ? [STAY] : [])
  if (path.startsWith('/rest/v1/rpc/')) {
    writes.push(path)
    return json(
      route,
      { code: '42501', message: 'Only front desk or admin access can do this' },
      403,
    )
  }
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const bottom = async () =>
  (await page.locator('nav[aria-label="Screens"]:visible').getByRole('link').allInnerTexts()).map(
    (t) => t.trim(),
  )

// ===== 2. A supervisor without admin access: sees, changes nothing ============
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
check(
  (await page.getByRole('link', { name: 'Check-Ins', exact: true }).count()) > 0 &&
    !(await page.getByRole('link', { name: 'Check a guest in' }).count()),
  'Home offers Check-Ins to look, not Check a guest in',
)
await page.getByRole('button', { name: 'Menu', exact: true }).click()
const menuOf = await page.getByRole('menu', { name: 'Menu' }).innerText()
await page.keyboard.press('Escape')
check(menuOf.includes('Supervisor') && !menuOf.includes('admin access'), 'the menu says Supervisor')

await page.goto(`${site.base}/check-ins/`)
await page.getByText('You can see every room and who is in it.').waitFor()
const free = page.locator('section[aria-label="Check-Ins"] button', { hasText: '102' })
check(await free.isDisabled(), 'a free room cannot be opened to check someone in')
await free.click({ force: true }).catch(() => {})
check(!(await page.getByRole('dialog').count()), 'tapping it opens nothing')
check(
  await page.locator('section[aria-label="Check-Ins"]').getByText('Ada Test').isVisible(),
  'the supervisor sees who is in each room',
)
await shot('j1-supervisor-check-ins-390')

await page.goto(`${site.base}/in-house/`)
await page.getByRole('button', { name: /Ada Test/ }).click()
const win = page.getByRole('dialog')
await win.getByRole('heading', { name: 'Ada Test' }).waitFor()
check(
  !(await win.getByRole('button', { name: 'Check out' }).count()) &&
    !(await win.getByRole('button', { name: 'Take a payment' }).count()) &&
    !(await win.getByRole('button', { name: /the day they leave$/ }).count()),
  "a guest's window has no Check out, no Take a payment and no extend",
)
check(
  (await win.getByText('The bill').isVisible()) &&
    (await win.getByRole('button', { name: 'Close' }).isVisible()),
  'the bill shows, and Close',
)
await shot('j2-supervisor-guest-390')
await win.getByRole('button', { name: 'Close' }).click()
check(writes.length === 0, 'the supervisor sent no change at all')

// ===== 3. The supervisor given admin access =================================
who.admin = true
await page.goto(`${site.base}/check-ins/`)
await page.getByRole('heading', { level: 1, name: 'Check-Ins' }).waitFor()
check(
  !(await page.getByText('You can see every room').count()) &&
    (await page.locator('section[aria-label="Check-Ins"] button', { hasText: '102' }).isEnabled()),
  'with admin access the rooms open again',
)

// ===== 4. Kitchen: its own places, never a guest's record ==============================
who.role = 'kitchen'
who.admin = false
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
const kitchenBar = await bottom()
check(
  kitchenBar.join(',') === 'Home,Menu',
  `kitchen has Home and Menu at the bottom, the rest on Home's big buttons (${kitchenBar.join(', ')})`,
)
check(
  !(await page
    .locator('main')
    .getByText(/Check a guest in|Guests in house|Gold List|in use|In house|first guest|See rooms/)
    .count()),
  'Home has no guest tiles, lists, steps or rooms in use for kitchen',
)
await shot('j3-kitchen-home-390')
check(
  (await page.getByRole('link', { name: 'Take an order' }).getAttribute('href')) === '/in-house/',
  'Home offers the kitchen Take an order, not rooms it has no screen for',
)
await page.goto(`${site.base}/in-house/`)
await page.getByRole('button', { name: /Ada Test/ }).waitFor()
const theirs = await page.locator('main').innerText()
check(
  !theirs.includes('+234') && !theirs.includes('120,000') && !theirs.includes('collected'),
  "the kitchen's In house has no phone number, room price or takings",
)
for (const where of ['check-ins', 'gold-list']) {
  await page.goto(`${site.base}/${where}/`)
  await page.waitForURL('**/home/')
  check(true, `a typed /${where}/ sends kitchen Home`)
}

// ===== 4b. Each job gets its own places, and none of the others ==============
// Behind the menu icon, and a typed address goes Home when it is not theirs
// (shared/places.ts; Anthony, 2026-12-21).
const menuListed = async () => {
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const words = (await page.getByRole('menuitem').allInnerTexts()).map((t) => t.trim())
  await page.keyboard.press('Escape')
  return words.filter((w) => w !== 'Lock screen' && w !== 'Sign out').join(',')
}
const SCOPES = [
  // role, behind the menu icon, an address not theirs, the bar, the big buttons
  [
    'admin',
    'History,Private Opinions',
    null,
    'Home,Requests,Rooms,Insights,Admin',
    'Check a guest in,Guests in house,Gold List,Pair a TV',
  ],
  [
    'front_desk',
    'Menu,History,Private Opinions,Details,Services',
    '/team/',
    'Home,Rooms,Insights',
    'Requests,Check a guest in,Guests in house,Gold List',
  ],
  ['housekeeping', '', '/insights/', 'Home,Rooms', 'Requests'],
  ['kitchen', '', '/team/', 'Home,Menu', 'Requests,Take an order'],
  ['bar', '', '/history/', 'Home,Menu', 'Requests,Take an order'],
  ['storekeeper', '', '/menu/', '', 'See rooms'],
  [
    'supervisor',
    'Private Opinions,Details,Team',
    '/history/',
    'Home,Requests,Insights',
    'Check-Ins,Guests in house,Gold List,See rooms',
  ],
]
for (const [role, expected, stray, bar, big] of SCOPES) {
  who.role = role
  who.admin = false
  await page.goto(`${site.base}/home/`)
  await page.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
  const has = (await bottom()).join(',')
  check(has === bar, `${role} has on the bar: ${bar || 'nothing, so no bar'} (${has})`)
  const keys = (
    await page
      .getByRole('navigation', { name: 'Quick actions' })
      .locator('a > span:nth-child(2)')
      .allInnerTexts()
  ).join(',')
  check(keys === big, `${role} has the big buttons: ${big} (${keys})`)
  const words = await menuListed()
  check(words === expected, `${role} has behind the menu: ${expected || 'nothing'} (${words})`)
  if (stray) {
    await page.goto(`${site.base}${stray}`)
    await page.waitForURL('**/home/')
    check(true, `a typed ${stray} sends ${role} Home`)
  }
}

// ===== 5. Widths =============================================================
who.role = 'supervisor'
for (const width of [320, 1280]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/check-ins/`)
  await page.getByText('You can see every room and who is in it.').waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  await shot(`j4-supervisor-check-ins-${width}`)
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('jobs')
