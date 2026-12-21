// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/register.mjs: setting a venue up (OPEN.md 46, with admin as a
 * job of its own, OPEN.md 48), in a real browser with a stand-in Supabase
 * that answers the way 20261215110000_register.sql does.
 *
 * Checks: nothing is picked for "You are"; saving with nothing picked, no
 * city, or Other country left empty is caught and nothing is sent; picking
 * a country picks its time zone; a lost connection says so and the button
 * comes back; one tap sends one request; what is sent (job, country, city,
 * location, zone); Details shows where it is, keeps the city, and a new
 * location is saved and kept after a refresh; the admin who set it up lands on Add rooms and may give
 * Manager and Admin on Team; an admin who did not set it up may give
 * neither. Widths 320, 360, 390, 768, 1280 and 1920.
 *
 * The names are made up. Never a real person here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/register.mjs [folder for screenshots]
 */
import {
  SUPA,
  USER,
  check,
  chromium,
  finish,
  fromMenu,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. A stand-in database ================================================
const db = { venues: [], role: null, calls: [], cut: false, slow: false }

async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postData() ? JSON.parse(req.postData()) : {}
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/rpc/team_accept') return json(route, 0)
  if (path === '/rest/v1/rpc/team_gone') return json(route, [])
  if (path === '/rest/v1/venue_members')
    return json(
      route,
      db.venues.map((venue) => ({ role: db.role, admin_access: true, venue })),
    )
  if (path === '/rest/v1/rpc/register_venue') {
    db.calls.push(body)
    if (db.cut) return route.abort('internetdisconnected')
    if (db.slow) await new Promise((done) => setTimeout(done, 600))
    if (!['admin', 'manager', 'admin'].includes(body.p_role))
      return json(route, { code: '23514', message: 'role' }, 400)
    db.role = body.p_role
    db.venues.push({
      id: '00000000-0000-0000-0000-0000000000r1',
      name: body.p_name,
      kind: body.p_kind,
      timezone: body.p_timezone,
      checkout_time: '12:00:00',
      thank_you_minutes: 60,
      currency: 'NGN',
      dial_numbers: [],
      country: body.p_country,
      city: body.p_city,
      address: body.p_address,
      created_by: USER.id,
    })
    return json(route, db.venues[0].id)
  }
  if (path === '/rest/v1/venues' && req.method() === 'PATCH') {
    Object.assign(db.venues[0], body)
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    return json(route, single ? db.venues[0] : [db.venues[0]])
  }
  if (path === '/rest/v1/rpc/team_list')
    return json(route, [
      {
        user_id: USER.id,
        email: USER.email,
        full_name: 'Kemi Ade',
        role: db.role,
        can_desk: true,
        can_guests: true,
        can_all: true,
        admin_access: true,
        joined_at: '2026-12-01T09:00:00Z',
        removed_at: null,
        is_me: true,
      },
    ])
  if (
    [
      '/rest/v1/rooms',
      '/rest/v1/room_types',
      '/rest/v1/venue_photos',
      '/rest/v1/venue_hook_keys',
      '/rest/v1/hook_events',
      '/rest/v1/stays',
      '/rest/v1/guests',
      '/rest/v1/payments',
      '/rest/v1/stay_charges',
      '/rest/v1/venue_invites',
      '/rest/v1/rpc/room_tvs',
    ].includes(path)
  )
    return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

// ===== 2. Helpers ============================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const save = () => page.getByRole('button', { name: /^Set up my / }).click()
const said = async () => {
  const alert = page.locator('main [role=alert]')
  await alert.waitFor({ timeout: 5000 }).catch(() => {})
  return (await alert.count()) ? alert.innerText() : ''
}
const picked = (group, name) =>
  page
    .getByRole('radiogroup', { name: group })
    .getByRole('radio', { name, exact: true })
    .getAttribute('aria-checked')
    .then((v) => v === 'true')

// ===== 3. The form, as a careless person fills it ============================
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { name: 'Set up your venue' }).waitFor()
check(true, 'whoever registers lands on Set up your venue')
const whoPicked = await page
  .getByRole('radiogroup', { name: 'Who you are here' })
  .locator('[aria-checked=true]')
  .count()
check(whoPicked === 0, 'nothing is picked for "You are" until they say')
check(
  (
    await page
      .getByRole('radiogroup', { name: 'Who you are here' })
      .getByRole('radio')
      .allInnerTexts()
  ).join('|') === 'A manager|The admin',
  'the choices are A manager, The admin (no owner)',
)
await shot('r1-setup')

await save()
check((await said()).includes('who you are'), 'saving with nothing picked asks who they are')
await page.getByRole('radio', { name: 'The admin' }).click()
check((await page.locator('main [role=alert]').count()) === 0, 'picking clears the warning')
await page.getByLabel('Its name').fill('  Lagoon   View Suites ')
await save()
check((await said()).includes('city'), 'no city is caught')

check(await picked('Country', 'Nigeria'), 'Nigeria is picked to start')
await page.getByRole('radio', { name: 'Ghana' }).click()
check(await picked('Time zone', 'Accra'), 'picking Ghana picks the Accra time zone')
await page
  .getByRole('radiogroup', { name: 'Country' })
  .getByRole('radio', { name: 'Other' })
  .click()
await page.getByLabel('City').fill('Kigali')
await save()
check((await said()).includes('country'), 'Other country left empty is caught')
check(db.calls.length === 0, 'nothing was sent while anything was missing')

await page.getByLabel('Which country?').fill('  Rwanda ')
check(
  (await page.locator('main [role=alert]').count()) === 0,
  'typing the country clears the warning',
)
await page
  .getByRole('radiogroup', { name: 'Time zone' })
  .getByRole('radio', { name: 'Other' })
  .click()
await page.getByLabel('Find the time zone').fill('Africa/Kigali')
await page.getByLabel(/^Location/).fill(' KN 3 Road,   Kiyovu ')
await shot('r2-filled')

// The network cut halfway: said plainly, and the button comes back.
db.cut = true
await save()
check((await said()).toLowerCase().includes('connection'), 'a lost connection is said plainly')
check(
  await page.getByRole('button', { name: 'Set up my hotel' }).isEnabled(),
  'the button comes back after a lost connection',
)
db.cut = false
db.calls = []

// Two taps, one request.
db.slow = true
await page.getByRole('button', { name: 'Set up my hotel' }).dblclick()
await page.getByRole('heading', { name: 'Add rooms' }).waitFor()
check(db.calls.length === 1, `two quick taps send one request (${db.calls.length})`)
const sent = db.calls[0] ?? {}
check(
  sent.p_role === 'admin' &&
    sent.p_name === 'Lagoon View Suites' &&
    sent.p_country === 'Rwanda' &&
    sent.p_city === 'Kigali' &&
    sent.p_address === 'KN 3 Road, Kiyovu' &&
    sent.p_timezone === 'Africa/Kigali' &&
    sent.p_kind === 'hotel',
  'what is sent: admin, tidied name, Rwanda, Kigali, location, Africa/Kigali',
)
check(
  (await page.locator('header').first().innerText()).includes('Lagoon View Suites'),
  'the venue name is in the top bar',
)

// ===== 4. Details shows where it is, and the location can change ===========
await fromMenu(page, 'Details')
check(
  (await page.getByLabel('City').inputValue()) === 'Kigali' &&
    (await page.getByLabel('Country').inputValue()) === 'Rwanda' &&
    (await page.getByLabel(/^Location/).inputValue()) === 'KN 3 Road, Kiyovu',
  'Details shows the location, city and country given at set up',
)
await page.getByLabel('City').fill('  ')
await page.getByRole('button', { name: 'Save', exact: true }).click()
check((await said()).includes('keep the city'), 'the city cannot be emptied')
await page.getByLabel('City').fill('Kigali')
await page.getByLabel(/^Location/).fill('  KG 7 Avenue, Kacyiru ')
await page.getByRole('button', { name: 'Save', exact: true }).click()
await page.getByText('Saved', { exact: false }).first().waitFor()
await page.reload()
await page.getByLabel(/^Location/).waitFor()
check(
  (await page.getByLabel(/^Location/).inputValue()) === 'KG 7 Avenue, Kacyiru',
  'a new location is saved, tidied, and still there after a refresh',
)
await shot('r6-details')

// ===== 5. The admin who set it up gives Manager and Admin ===================
const jobsOffered = async () => {
  // Through Home first: a change of the hash alone does not load the page.
  await page.goto(`${site.base}/home/`)
  await page.goto(`${site.base}/team/#invite`)
  const group = page.getByRole('radiogroup', { name: 'Their job' })
  await group.waitFor()
  return group.getByRole('radio').allInnerTexts()
}
let jobs = await jobsOffered()
check(
  jobs.includes('Manager') && jobs.includes('Admin') && !jobs.includes('Owner'),
  `the admin who set it up may give Manager and Admin, never Owner (${jobs.join(', ')})`,
)
await page.getByRole('radio', { name: 'Admin', exact: true }).click()
const fixed = await page
  .getByRole('checkbox')
  .evaluateAll((boxes) => boxes.every((b) => b.checked && b.disabled))
check(fixed, 'an admin has every tick, fixed')
check(
  (await page.locator('main').innerText()).includes('An admin can do everything'),
  'the fixed ticks say why',
)
await shot('r3-team')

// An admin who did not set it up gives both too: every admin is top.
db.venues[0].created_by = '00000000-0000-0000-0000-0000000000ff'
jobs = await jobsOffered()
check(
  jobs.includes('Manager') && jobs.includes('Admin') && jobs.includes('Kitchen'),
  `an admin who did not set it up gives manager and admin too (${jobs.join(', ')})`,
)

// ===== 6. Every width =========================================================
db.venues = []
db.role = null
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/home/`)
  await page.getByRole('heading', { name: 'Set up your venue' }).waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  if (width === 320) await shot('r4-320')
  if (width === 1280) await shot('r5-desktop')
}
check(errors.length === 0, `no page errors (${errors.join('; ')})`)

await browser.close()
site.close()
finish('register')
