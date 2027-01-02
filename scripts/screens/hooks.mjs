// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/hooks.mjs: use the Booking system panel in Details in a real
 * browser (BUILD B.3), with a stand-in Supabase that keeps the key the way
 * hook_key_new and hook_key_stop do.
 *
 * Checks: an admin sees the address of this site and "No key yet"; Make a
 * key asks first with the PIN, and Cancel or a wrong PIN makes nothing; Make the key shows the key
 * once, Copy copies it, and after Done it is never on the page again; a
 * refresh shows the key's last 4 and no key itself; Make a new key warns
 * that the old one stops; Stop the key asks, Keep it keeps it, Stop stops
 * it; Escape closes the window; the last messages list in plain words with
 * no name or phone, and a refused one is marked; a database refusal shows
 * in plain words; front desk and a restaurant's admin see no panel; no
 * sideways scroll at 320, 390 and 1280, and the window fits a 320 screen.
 *
 * The names are made up. Never a real guest or a real key here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/hooks.mjs [folder for screenshots]
 */
import {
  pinWord,
  typePin,
  SUPA,
  USER,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'
import { RESTAURANT, VENUE } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const ago = (m) => new Date(Date.now() - m * 60000).toISOString()

// ===== 1. A stand-in database ================================================
const db = {
  role: 'admin',
  venue: VENUE,
  key: null,
  made: 0,
  stops: 0,
  refuse: null,
  events: [
    { id: 'e1', event: 'booking', external_ref: 'RES-1', result: 'ok', at: ago(5) },
    { id: 'e2', event: 'check_in', external_ref: 'RES-2', result: 'unknown_room', at: ago(9) },
    { id: 'e3', event: 'unknown', external_ref: null, result: 'bad_event', at: ago(30) },
  ],
}
const fake = () => 'agh_' + String(db.made).repeat(64).slice(0, 64)
async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postData() ? JSON.parse(req.postData()) : null
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: db.role, venue: db.venue }])
  if (path === '/rest/v1/venue_hook_keys') {
    if (new URL(req.url()).searchParams.get('select').includes('key_hash'))
      return json(route, { message: 'permission denied' }, 403)
    return json(route, db.key ? [db.key] : [])
  }
  if (path === '/rest/v1/hook_events') return json(route, db.events)
  if (path === '/rest/v1/rpc/hook_key_new') {
    if (pinWord(body)) return json(route, pinWord(body))
    if (db.refuse) return json(route, { code: 'P0001', message: db.refuse }, 400)
    db.made++
    const key = fake()
    db.key = { id: `k${db.made}`, key_hint: key.slice(-4), created_at: ago(0), last_used_at: null }
    return json(route, key)
  }
  if (path === '/rest/v1/rpc/hook_key_stop') {
    if (pinWord(body)) return json(route, pinWord(body))
    db.stops++
    db.key = null
    return json(route, 'done')
  }
  if (path.startsWith('/rest/v1/')) return json(route, [])
  return json(route, { message: `not stood in: ${path}` }, 404)
}

// ===== 2. As an admin of a hotel =============================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: site.base })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const panel = () => page.locator('section[aria-label="Booking system"]')
const dialog = () => page.locator('[role=dialog], [role=alertdialog]')
const button = (name) => page.getByRole('button', { name, exact: true })

await page.goto(`${site.base}/details/`)
await panel().getByText('No key yet').waitFor()
check(
  (await panel().getByRole('textbox', { name: 'Address' }).inputValue()) ===
    `${site.base}/api/hooks/bookings`,
  'the address is this site’s own',
)
await panel().getByRole('button', { name: 'Copy' }).click()
check(
  (await page.evaluate(() => navigator.clipboard.readText())) === `${site.base}/api/hooks/bookings`,
  'Copy copies the address',
)
const lines = await panel().locator('li').allInnerTexts()
check(lines[0].startsWith('Booking RES-1: done'), `a message in plain words (${lines[0]})`)
check(lines[1].includes('no such room here'), 'a refused message says why')
check(lines[2].startsWith('Message: not understood'), 'a message not understood says so')
check(
  (await panel().locator('li').nth(1).getAttribute('class')) !== '',
  'a refused message is marked',
)
check((await panel().locator('li').nth(0).getAttribute('class')) === '', 'a done message is not')
await shot('h1-no-key')

// Make a key: asks first, with the PIN; Cancel makes nothing.
await button('Make a key').click()
check(
  (await dialog().innerText()).includes('shown once') ||
    (await dialog().innerText()).includes('You see it once'),
  'Make a key says it is shown once',
)
await button('Cancel').click()
check((await dialog().count()) === 0 && db.made === 0, 'Cancel makes nothing')
await button('Make a key').click()
await page.keyboard.press('Escape')
check((await dialog().count()) === 0 && db.made === 0, 'Escape closes and makes nothing')

// Make the key: shown once, copied, then gone.
await button('Make a key').click()
await typePin(page, '1111')
await dialog().getByText('That PIN is not right').waitFor()
check(db.made === 0, 'a wrong PIN makes no key')
await typePin(page)
await dialog().getByLabel('New key').waitFor()
const shown = await dialog().getByLabel('New key').inputValue()
check(shown === fake() && db.made === 1, 'the new key is shown')
await shot('h2-new-key')
await button('Copy the key').click()
check(
  (await page.evaluate(() => navigator.clipboard.readText())) === shown,
  'Copy the key copies it',
)
check(
  (await dialog().getByRole('button', { name: 'Copied' }).count()) === 1,
  'the button says Copied',
)
await button('Done').click()
check((await dialog().count()) === 0, 'Done closes the window')
check(!(await page.content()).includes(shown), 'after Done the key is nowhere on the page')
check(
  (await panel().innerText()).includes(`ending ${shown.slice(-4)} is working`),
  'the panel shows the last 4',
)
check((await panel().innerText()).includes('New key made'), 'and says the key was made')
await page.reload()
await panel().getByText('is working').waitFor()
check(!(await page.content()).includes(shown), 'a refresh never shows the key')
check(
  (await panel().innerText()).includes('No message with it yet'),
  'a new key has no message yet',
)

// Make a new key: warns the old one stops.
await button('Make a new key').click()
check((await dialog().innerText()).includes('stops at once'), 'a new key warns the old one stops')
db.refuse = 'too_many_keys'
await typePin(page)
await dialog().getByRole('alert').waitFor()
check(
  (await dialog().getByRole('alert').innerText()).includes('wait an hour'),
  'a refusal in plain words',
)
db.refuse = null
await button('Cancel').click()

// Stop the key: asks with the PIN; Cancel keeps it; the PIN stops it.
await button('Stop the key').click()
check((await dialog().innerText()).includes('can no longer send'), 'Stop says what happens')
await shot('h3-stop')
await button('Cancel').click()
check(db.stops === 0 && (await panel().innerText()).includes('is working'), 'Cancel keeps the key')
await button('Stop the key').click()
await typePin(page)
await panel().getByText('Key stopped').waitFor()
await panel().getByText('No key yet').waitFor()
check(db.stops === 1 && (await panel().innerText()).includes('No key yet'), 'Stop stops the key')

// Help for the developer.
await page.getByText(/For your booking system.s developer/).click()
check(
  (await panel().locator('pre').innerText()).includes('"event": "check_out"'),
  'the developer sees every message',
)

// No sideways scroll; the window fits a small screen.
for (const width of [320, 390, 1280]) {
  await page.setViewportSize({ width, height: 800 })
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  check(!wide, `no sideways scroll at ${width}`)
}
await page.setViewportSize({ width: 320, height: 568 })
await button('Make a key').click()
const box = await dialog().boundingBox()
check(box.x >= 0 && box.x + box.width <= 320 && box.height <= 568, 'the window fits a 320 screen')
await shot('h4-small')
await page.keyboard.press('Escape')

// ===== 3. Front desk, and a restaurant's admin, see no panel ================
db.role = 'front_desk'
await page.reload()
await page.getByRole('heading', { name: 'Details' }).waitFor()
check((await panel().count()) === 0, 'front desk sees no Booking system')
db.role = 'admin'
db.venue = RESTAURANT
await page.reload()
await page.getByRole('heading', { name: 'Details' }).waitFor()
check((await panel().count()) === 0, 'a restaurant sees no Booking system')

check(errors.length === 0, `no page errors (${errors.join('; ')})`)
await browser.close()
site.close()
finish('hooks')
