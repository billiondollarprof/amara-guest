// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/venue.mjs: use the venue screens in a real browser as an owner
 * and as front desk, with a stand-in Supabase that remembers what is saved.
 *
 * Checks: set up a venue, add a run of rooms and one room, a duplicate is
 * refused, rename and archive a room in the floating window, bring it
 * back, save the details, refresh keeps everything, front desk cannot
 * change anything, no sideways scroll at any width.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/venue.mjs [folder for screenshots]
 */
import {
  asking,
  SUPA,
  USER,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
  fromAdmin,
  fromMenu,
} from './lib.mjs'
import { addRoomChecks, roomTypeChecks } from './venue-types.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. A stand-in database ================================================
const db = { venues: [], members: [], rooms: [], types: [], role: 'admin' }
let nextId = 1
const id = () => `00000000-0000-0000-0000-${String(nextId++).padStart(12, '0')}`
const eq = (url, key) => url.searchParams.get(key)?.replace(/^eq\./, '')

async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const body = req.postDataJSON?.() ?? null
  const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
  const path = url.pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members' && req.method() === 'GET') {
    const mine = db.members.filter((m) => m.user_id === eq(url, 'user_id'))
    return json(
      route,
      mine.map((m) => ({
        role: db.role,
        admin_access: db.adminAccess === true,
        venue: db.venues.find((v) => v.id === m.venue_id),
      })),
    )
  }
  if (path === '/rest/v1/rpc/register_venue') {
    const venue = {
      id: id(),
      name: body.p_name,
      kind: body.p_kind,
      timezone: body.p_timezone,
      wifi_name: null,
      wifi_password: null,
      breakfast_from: null,
      breakfast_to: null,
      checkout_time: '12:00:00',
      thank_you_minutes: 60,
      currency: 'NGN',
      dial_numbers: [],
      country: body.p_country,
      city: body.p_city,
      address: body.p_address,
      created_by: USER.id,
    }
    db.venues.push(venue)
    db.members.push({ venue_id: venue.id, user_id: USER.id })
    return json(route, venue.id)
  }
  if (path === '/rest/v1/venues' && req.method() === 'PATCH') {
    if (!isAdmin()) return json(route, { code: 'PGRST116', message: 'no rows' }, 406)
    const venue = db.venues.find((v) => v.id === eq(url, 'id'))
    Object.assign(venue, body)
    return json(route, single ? venue : [venue])
  }
  if (path === '/rest/v1/room_types' && req.method() === 'GET')
    return json(
      route,
      db.types.filter((t) => t.venue_id === eq(url, 'venue_id')),
    )
  if (path === '/rest/v1/room_types' && req.method() === 'POST') {
    if (!isAdmin()) return json(route, { code: '42501', message: 'row-level security' }, 403)
    const made = { id: id(), archived_at: null, ...body }
    db.types.push(made)
    return json(route, single ? made : [made], 201)
  }
  if (path === '/rest/v1/room_types' && req.method() === 'PATCH') {
    const type = db.types.find((t) => t.id === eq(url, 'id'))
    Object.assign(type, body)
    return json(route, single ? type : [type])
  }
  if (path === '/rest/v1/stays' && req.method() === 'GET') return json(route, [])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, [])
  if (path === '/rest/v1/venue_hook_keys') return json(route, [])
  if (path === '/rest/v1/hook_events') return json(route, [])
  if (path === '/rest/v1/rooms' && req.method() === 'GET')
    return json(
      route,
      db.rooms.filter((r) => r.venue_id === eq(url, 'venue_id')),
    )
  if (path === '/rest/v1/rooms' && req.method() === 'POST') {
    if (!isAdmin()) return json(route, { code: '42501', message: 'row-level security' }, 403)
    const rows = Array.isArray(body) ? body : [body]
    const taken = (n) =>
      db.rooms.some((r) => !r.archived_at && r.number.toLowerCase() === n.toLowerCase())
    if (rows.some((r) => taken(r.number)))
      return json(route, { code: '23505', message: 'duplicate key' }, 409)
    const made = rows.map((r) => ({
      id: id(),
      name: null,
      room_type_id: null,
      archived_at: null,
      ...r,
    }))
    db.rooms.push(...made)
    return json(route, made, 201)
  }
  if (path === '/rest/v1/rooms' && req.method() === 'PATCH') {
    const room = db.rooms.find((r) => r.id === eq(url, 'id'))
    Object.assign(room, body)
    return json(route, single ? room : [room])
  }
  if (path === '/rest/v1/venue_photos') return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}
// Admin access as the database decides it (20261215050000_jobs_access).
const isAdmin = () =>
  db.role === 'admin' ||
  db.role === 'manager' ||
  (db.role === 'supervisor' && db.adminAccess === true)

// ===== 2. As the owner =======================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })

await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { name: 'Set up your venue' }).waitFor()
check(true, 'a new admin is asked to set up the venue')
await shot('v1-setup')

await page.getByRole('radio', { name: 'The admin' }).click()
await page.getByRole('button', { name: 'Set up my hotel' }).click()
check(
  await page
    .locator('main [role=alert]')
    .innerText()
    .then((t) => t.includes('its name')),
  'no name is refused',
)
await page.getByLabel('Its name').fill('  The   Palm Court ')
await page.getByLabel('City').fill('Lagos')
await page
  .getByRole('radiogroup', { name: 'Time zone' })
  .getByRole('radio', { name: 'Other' })
  .click()
await page.getByLabel('Find the time zone').fill('Mars/Olympus')
await page.getByRole('button', { name: 'Set up my hotel' }).click()
check(
  await page
    .locator('main [role=alert]')
    .innerText()
    .then((t) => t.includes('time zone')),
  'an unknown time zone is refused',
)
await page.getByRole('radio', { name: 'Accra' }).click()
await page.getByRole('button', { name: 'Set up my hotel' }).click()
await page.getByRole('heading', { name: 'Add rooms' }).waitFor()
check(
  db.venues[0]?.name === 'The Palm Court' && db.venues[0]?.timezone === 'Africa/Accra',
  'the venue is saved, name tidied, time zone kept',
)
check(
  (await page.locator('header').first().innerText()).includes('The Palm Court'),
  'the venue name is in the top bar',
)

// Adding rooms, with their room type (venue-types.mjs).
await addRoomChecks({ page, db, check, shot })
await shot('v2-rooms')

// Corridor order: 101 ... 112, then Garden Suite.
const order = await page
  .locator('section[aria-label="Your rooms"] button span:first-child')
  .allInnerTexts()
check(
  order[0] === '101' && order[11] === '112' && order[12] === 'Garden Suite',
  `rooms in corridor order (${order.slice(0, 3).join(',')}...)`,
)

// Rename and archive in the floating window.
await page.getByRole('button', { name: '105' }).click()
await page.getByRole('dialog').waitFor()
await shot('v3-room-window')
await page.getByLabel('A name guests see').fill('Ocean View')
await page.getByRole('button', { name: 'Save', exact: true }).click()
await page.getByRole('dialog').waitFor({ state: 'detached' })
check(
  (await page.getByRole('button', { name: /105/ }).innerText()).includes('Ocean View'),
  'a room is renamed',
)
await page.getByRole('button', { name: /105/ }).click()
await page.getByRole('button', { name: 'Archive' }).click()
check(
  await asking(page).getByText('Past stays keep it').isVisible(),
  'archive asks first, in the middle, and says what happens',
)
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!db.rooms.find((r) => r.number === '105').archived_at, 'Cancel changes nothing')
await page.getByRole('button', { name: 'Archive' }).click()
await asking(page).getByRole('button', { name: 'Archive 105' }).click()
await page.getByRole('dialog').waitFor({ state: 'detached' })
check(!!db.rooms.find((r) => r.number === '105').archived_at, 'Archive 105 archives it')
check(
  (await page.getByRole('heading', { name: /Your rooms/ }).innerText()).includes('12'),
  'the list now shows 12',
)
await page.getByRole('button', { name: /See archived rooms \(1\)/ }).click()
await page.getByRole('button', { name: /105/ }).click()
await page.getByRole('button', { name: 'Bring it back' }).click()
await page.getByRole('dialog').waitFor({ state: 'detached' })
check(!db.rooms.find((r) => r.number === '105').archived_at, 'Bring it back restores it')
await page.keyboard.press('Escape')

await roomTypeChecks({ page, db, check, shot })

// Details.
await fromAdmin(page, 'Details')
await page.getByLabel('Wi-Fi name').fill('PalmCourt-Guest')
await page
  .getByRole('combobox', { name: 'Breakfast hours' })
  .selectOption({ label: '07:00 to 10:00' })
await page.getByLabel('Checkout', { exact: true }).selectOption({ label: '11:00' })
// Lunch typed with Other; dinner may end after midnight; a half filled meal is refused.
await page.getByRole('combobox', { name: 'Lunch hours' }).selectOption({ label: 'Other hours' })
await page.getByLabel('Lunch starts').fill('12:30')
await page.getByRole('button', { name: 'Save', exact: true }).click()
check(
  (await page.locator('main').getByRole('alert').innerText()).includes(
    'Lunch: please give when it starts and when it ends',
  ),
  'a meal with only a start is refused, naming it',
)
await page.getByLabel('Lunch ends').fill('15:00')
await page.getByRole('combobox', { name: 'Dinner hours' }).selectOption({ label: 'Other hours' })
await page.getByLabel('Dinner starts').fill('19:00')
await page.getByLabel('Dinner ends').fill('00:30')
// The room phone numbers: two picked, then one with a name and no number.
await page.getByLabel('Add a number').selectOption({ label: 'Front Desk' })
await page.getByLabel('Add a number').selectOption({ label: 'Room Service' })
check(
  (await page.getByLabel('Number for Room Service').inputValue()) === '1',
  'a picked line starts with the next number',
)
check(
  (await page.getByLabel('Add a number').locator('option', { hasText: 'Front Desk' }).count()) ===
    0,
  'a line already added is not offered again',
)
await page.getByLabel('Add a number').selectOption({ label: 'Other' })
await page.getByLabel('Name of line 3').fill('Pool bar')
await page.getByLabel('Number for Pool bar').fill('')
await page.getByRole('button', { name: 'Save', exact: true }).click()
check(
  (await page.locator('main').getByRole('alert').innerText()).includes('Pool bar'),
  'a line with no number is refused, naming it',
)
await page.getByLabel('Number for Pool bar').fill('5')
await page.getByRole('button', { name: 'Save', exact: true }).click()
await page.getByText('Saved.').waitFor()
const v = db.venues[0]
check(
  v.wifi_name === 'PalmCourt-Guest' &&
    v.breakfast_from === '07:00' &&
    v.breakfast_to === '10:00' &&
    v.checkout_time === '11:00',
  'details saved with one tap times',
)
check(
  v.lunch_from === '12:30' &&
    v.lunch_to === '15:00' &&
    v.dinner_from === '19:00' &&
    v.dinner_to === '00:30',
  `lunch and dinner saved, dinner past midnight (${v.lunch_from} ${v.lunch_to} ${v.dinner_from} ${v.dinner_to})`,
)
check(
  JSON.stringify(v.dial_numbers) ===
    JSON.stringify([
      { number: '0', label: 'Front Desk' },
      { number: '1', label: 'Room Service' },
      { number: '5', label: 'Pool bar' },
    ]),
  `the room phone numbers are saved (${JSON.stringify(v.dial_numbers)})`,
)
await shot('v4-details')

// Refresh keeps everything, and stays on the screen it was on.
await page.reload()
await page.getByRole('tabpanel', { name: 'Details' }).waitFor()
await page.getByLabel('Wi-Fi name').waitFor()
check(page.url().endsWith('/admin/?tab=details'), 'a refresh stays on Details, in Admin')
check(
  (await page.getByLabel('Number for Pool bar').inputValue()) === '5',
  'after a refresh the room phone numbers are still there',
)
await page.getByRole('link', { name: 'Rooms', exact: true }).click()
await page.getByRole('heading', { name: /Your rooms \(13\)/ }).waitFor()
check(true, 'a refresh shows the venue and its 13 rooms')

// ===== 3. As front desk ======================================================
db.role = 'front_desk'
await page.reload()
await page.getByRole('link', { name: 'Rooms', exact: true }).click()
await page.getByRole('heading', { name: /Your rooms/ }).waitFor()
check(
  !(await page.getByRole('heading', { name: 'Add rooms' }).isVisible()),
  'front desk has no Add rooms',
)
await page.getByRole('button', { name: '101' }).click()
check(
  await page.getByLabel('Number or name on the door').isDisabled(),
  'front desk sees a room read only',
)
check(
  !(await page.getByRole('button', { name: 'Archive' }).isVisible()),
  'front desk cannot archive',
)
await page.getByRole('button', { name: 'Close' }).click()
const fdTypes = page.getByRole('region', { name: 'Room types and prices' })
check(
  (await fdTypes.innerText()).includes('₦120,000 a night') &&
    (await fdTypes.getByRole('button').count()) === 0,
  'front desk sees the prices and cannot change them',
)
await fromMenu(page, 'Details')
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
check(
  await page.getByText('Only someone with admin access can change these.').isVisible(),
  'front desk is told who can change details',
)
check(await page.getByLabel('Wi-Fi name').isDisabled(), 'front desk sees the Wi-Fi read only')
check(
  (await page.getByText('Set by the admin', { exact: true }).count()) === 3 &&
    (await page.getByText('07:00 to 10:00', { exact: true }).isVisible()) &&
    (await page.getByRole('combobox', { name: 'Breakfast hours' }).count()) === 0,
  'meals the admin set are words only for front desk, and say so',
)
// The admin clears breakfast: now front desk may fill it in, on this device.
db.venues[0].breakfast_from = null
db.venues[0].breakfast_to = null
await page.reload()
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
check(
  (await page.getByRole('combobox', { name: 'Breakfast hours' }).isEnabled()) &&
    (await page.getByRole('combobox', { name: 'Lunch hours' }).count()) === 0 &&
    (await page.getByText('Set by the admin', { exact: true }).count()) === 2,
  'a meal the admin left open is open to front desk',
)
const patches = []
page.on('request', (r) => r.method() === 'PATCH' && patches.push(r.url()))
await page
  .getByRole('combobox', { name: 'Breakfast hours' })
  .selectOption({ label: '06:30 to 10:30' })
await page.getByRole('button', { name: 'Save', exact: true }).click()
await page.getByText('Saved on this device.').waitFor()
check(
  patches.length === 0 && db.venues[0].breakfast_from === null,
  'front desk times stay on the device',
)
await page.reload()
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
check(
  (await page
    .getByRole('combobox', { name: 'Breakfast hours' })
    .evaluate((el) => el.selectedOptions[0].textContent)) === '06:30 to 10:30',
  'after a refresh this device remembers the times',
)
await shot('v6-details-front-desk')

// A plain supervisor sees the details and changes nothing (BUILD A.1).
db.role = 'supervisor'
db.adminAccess = false
await page.reload()
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
check(
  (await page.getByLabel('Wi-Fi name').isDisabled()) &&
    (await page.getByText('Only someone with admin access can change these.').isVisible()),
  'a supervisor without admin access sees the details and changes nothing',
)

// Given admin access, the supervisor can.
db.adminAccess = true
await page.reload()
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
await page.getByRole('button', { name: 'Menu', exact: true }).click()
const supervisorMenu = await page.getByRole('menu', { name: 'Menu' }).innerText()
await page.keyboard.press('Escape')
check(
  !(await page.getByLabel('Wi-Fi name').isDisabled()) &&
    (await page.getByLabel('Lunch starts').isEnabled()) &&
    (await page.getByText('Only someone with admin access').count()) === 0 &&
    supervisorMenu.includes('Supervisor, admin access'),
  'a supervisor with admin access can change the details, and the menu says so',
)
db.adminAccess = false

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 4. Widths =============================================================
db.role = 'admin'
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/home/`)
  await page.getByRole('link', { name: 'Rooms', exact: true }).click()
  await page.getByRole('heading', { name: /Your rooms/ }).waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  if (width === 320) {
    await page.getByRole('button', { name: '101' }).click()
    const box = await page.getByRole('dialog').boundingBox()
    check(box && box.x >= 0 && box.x + box.width <= width, 'the room window fits a 320 screen')
    await page.keyboard.press('Escape')
  }
}
await page.setViewportSize({ width: 1280, height: 900 })
await shot('v5-desktop')

await browser.close()
site.close()
finish('venue')
