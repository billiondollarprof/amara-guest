// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv.mjs: pair a TV, from both ends, in a real browser.
 *
 * The TV end: the page gets a code, keeps its secret, shows the same code
 * after a reload, turns into the room once paired, starts again when its
 * secret is unknown, says it is connecting when the Worker is unreachable,
 * and fits a 720p, 1080p and 4K screen.
 *
 * The staff end, on TVs: a short code never leaves the phone, a wrong one is
 * said plainly, a right one pairs; the TV's QR code brings its letters, and
 * nothing pairs by itself; a second TV for a room and unpairing ask first.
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
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. A stand-in Worker and database =====================================
const tv = { tokens: [], code: 'KMRTXH', paired: false, status: 200, starts: 0 }
const room = {
  id: '00000000-0000-0000-0000-0000000000r1'.slice(0, 36),
  venue_id: '00000000-0000-0000-0000-0000000000b1',
  number: '101',
  floor: '1',
  name: null,
  archived_at: null,
}
const ROOMS = [
  room,
  { ...room, id: '00000000-0000-0000-0000-0000000000c2', number: '102' },
  { ...room, id: '00000000-0000-0000-0000-0000000000c3', number: '201', floor: '2' },
  { ...room, id: '00000000-0000-0000-0000-0000000000c4', number: '202', floor: '2' },
]
const VENUE = {
  id: room.venue_id,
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
}
const staff = { role: 'admin', tv: null, pairCalls: 0 }

async function worker(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  if (tv.status !== 200) return json(route, { error: 'x' }, tv.status)
  if (path === '/api/tv/pair/start') {
    tv.starts++
    const sent = req.postDataJSON?.() ?? {}
    const token = sent.token ?? `tok${tv.starts}`.padEnd(43, 'x')
    if (!tv.tokens.includes(token)) tv.tokens.push(token)
    return json(route, { token, code: tv.code, expiresAt: '2099-01-01T00:00:00Z', paired: false })
  }
  if (path === '/api/tv/me') {
    const token = (req.headers()['authorization'] ?? '').replace('Bearer ', '')
    if (!tv.tokens.includes(token)) return json(route, { error: 'unknown' }, 401)
    if (tv.paired)
      return json(route, {
        paired: true,
        venue: { name: 'The Palm Court' },
        room: { number: '101', name: null },
      })
    return json(route, { paired: false, code: tv.code, expiresAt: '2099-01-01T00:00:00Z' })
  }
  return json(route, { error: 'not_found' }, 404)
}

async function supabase(route) {
  if (staff.dead) return route.abort()
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postDataJSON?.() ?? null
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: staff.role, venue: VENUE }])
  if (path === '/rest/v1/rooms') return json(route, ROOMS)
  if (path === '/rest/v1/stays') return json(route, [])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, staff.tv ? [staff.tv] : [])
  if (path === '/rest/v1/rpc/pair_tv') {
    staff.pairCalls++
    if (body.p_code !== 'KMRTXH') return json(route, 'wrong_code')
    staff.tv = {
      room_id: body.p_room_id,
      paired_at: new Date().toISOString(),
      last_seen_at: new Date().toISOString(),
    }
    if (staff.lose) {
      staff.lose = false
      return route.abort()
    }
    return json(route, 'ok')
  }
  if (path === '/rest/v1/rpc/unpair_tv') {
    staff.tv = null
    return json(route, null)
  }
  if (path === '/rest/v1/venue_photos') return json(route, [])
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

const browser = await chromium.launch()
const errors = []

// ===== 2. The TV end =========================================================
const tvContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
await tvContext.route(`${site.base}/api/**`, worker)
const screen = await tvContext.newPage()
screen.on('pageerror', (e) => errors.push(e.message))
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` })

await screen.goto(`${site.base}/tv/`)
await screen.getByRole('heading', { name: 'Pair this TV' }).waitFor()
const letters = await screen.locator('[aria-label^="Code"] span').allInnerTexts()
check(letters.join('') === 'KMRTXH', `the TV shows its 6 letter code (${letters.join('')})`)
const token = await screen.evaluate(() => localStorage.getItem('amara-guest-tv-token'))
check(token && token.length === 43, 'the TV keeps its secret')
check(!(await screen.url()).includes(token), 'the secret is not in the address')
await shot(screen, 't1-tv-code-1080')
check(
  (await screen.locator('[data-qr]').getAttribute('data-qr')) === `${site.base}/tvs/?code=KMRTXH`,
  'beside it, a code to scan that opens TVs with the letters in',
)

await screen.reload()
await screen.getByRole('heading', { name: 'Pair this TV' }).waitFor()
check(
  (await screen.evaluate(() => localStorage.getItem('amara-guest-tv-token'))) === token &&
    tv.tokens.length === 1,
  'a reload keeps the same secret',
)

for (const [w, h, name] of [
  [1280, 720, '720p'],
  [3840, 2160, '4K'],
]) {
  await screen.setViewportSize({ width: w, height: h })
  const box = await screen.locator('[aria-label^="Code"]').boundingBox()
  const wide = await screen.evaluate(() => document.documentElement.scrollWidth)
  check(box && box.x >= 0 && box.x + box.width <= w && wide <= w, `the code fits a ${name} TV`)
  const scan = await screen.locator('[data-qr]').boundingBox()
  check(
    scan && scan.width > h * 0.3 && scan.x >= 0 && scan.x + scan.width < box.x,
    `the code to scan is big, and beside the letters at ${name}`,
  )
  check(box && box.height > h * 0.07, `the code is large enough to read across a room at ${name}`)
}
await screen.setViewportSize({ width: 1920, height: 1080 })

// The network goes while the code is up: the code stays, and pairs after.
tv.status = 503
await screen.waitForTimeout(6000)
check(
  (await screen.getByRole('heading', { name: 'Pair this TV' }).isVisible()) &&
    !(await screen.getByText('Connecting to the internet').isVisible()),
  'a lost network leaves the code on the screen',
)
tv.status = 200
await screen.evaluate(() => window.dispatchEvent(new Event('online')))

// Paired: the TV turns into the room within its 5 second check.
tv.paired = true
await screen.getByRole('heading', { name: 'Room 101' }).waitFor({ timeout: 8000 })
check(true, 'once paired, the TV shows its room within 5 seconds')
check(await screen.getByText('The Palm Court. This TV is ready').isVisible(), 'it names the venue')
await shot(screen, 't2-tv-paired')

// The network goes, in both ways it can: refused, and cut. The room stays.
for (const [how, cut] of [
  ['the server failing', () => (tv.status = 503)],
  ['no internet at all', () => tvContext.setOffline(true)],
]) {
  await cut()
  await screen.evaluate(() => window.dispatchEvent(new Event('online')))
  await screen.waitForTimeout(1500)
  check(
    (await screen.getByRole('heading', { name: 'Room 101' }).isVisible()) &&
      !(await screen.getByText('Connecting to the internet').isVisible()),
    `${how} leaves the room on the screen`,
  )
}
tv.status = 200
await tvContext.setOffline(false)

// An unknown secret: start again with a new one.
tv.paired = false
tv.tokens = []
await screen.reload()
await screen.getByRole('heading', { name: 'Pair this TV' }).waitFor()
const fresh = await screen.evaluate(() => localStorage.getItem('amara-guest-tv-token'))
check(fresh && fresh !== token, 'an unknown secret is replaced, and a code shown')

// The Worker unreachable.
tv.status = 503
await screen.reload()
await screen.getByText('Connecting to the internet').waitFor()
check(true, 'the TV says it is connecting when the Worker fails')
tv.status = 200

// ===== 3. The staff end: typing the letters ==================================
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const nudges = []
await context.route(`${site.base}/api/tv/nudge`, (route) => {
  nudges.push(1)
  return json(route, { ok: true })
})
const page = await context.newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${site.base}/home/`)
await page
  .getByRole('navigation', { name: 'Quick actions' })
  .getByRole('link', { name: 'Pair a TV' })
  .click()
await page.waitForURL('**/tvs/')
const form = page.getByRole('form', { name: 'Pair a TV' })
const list = page.getByRole('region', { name: 'Your TVs' })
const tile = (n) => list.getByRole('button', { name: new RegExp(`^${n}\\b`) })
const press = (name) => form.getByRole('button', { name }).click()
await form.waitFor()
check(
  (await form.innerText()).includes(`${new URL(site.base).host}/tv`),
  'it says the address to open on the TV',
)
check((await tile(101).innerText()).includes('No TV'), 'a room with no TV says so')
await page.screenshot({ path: `${SHOTS}/t3-tvs-390.png`, fullPage: true })

await form.getByLabel('Code on the TV').fill('KMR')
await press('Pair the TV')
check((await form.getByRole('alert').innerText()).includes('6 letters'), 'a short code is refused')
await form.getByLabel('Code on the TV').fill('abcdef')
check(
  (await form.getByLabel('Code on the TV').inputValue()) === 'ABCDEF',
  'letters show in capitals as typed',
)
await press('Pair the TV')
check((await form.getByRole('alert').innerText()).includes('pick the room'), 'no room is refused')
check(staff.pairCalls === 0, 'neither reaches the database')
await tile(101).click()
await press('Pair with Room 101')
await form.getByText('That code is not right').waitFor()
check(true, 'tapping a room picks it, and a wrong code is refused in plain words')
await form.getByLabel('Code on the TV').fill('kmr txh')
await form.getByLabel('Code on the TV').press('Enter')
await form.getByText('Room 101 has its TV').waitFor()
check(!!staff.tv, 'the right code pairs, typed loosely, with Enter')
await tile(101).getByText('On', { exact: true }).waitFor()
check((await list.innerText()).includes('On (1)'), 'the list says the TV is on')

// ===== 4. From the TV's own QR code ==========================================
await page.goto(`${site.base}/tvs/?code=KMRTXH`)
await form.getByText('Check that the TV shows these letters').waitFor()
const calls = staff.pairCalls
check(
  (await form.getByLabel('Code K M R T X H').isVisible()) &&
    !(await form.getByLabel('Code on the TV').count()) &&
    (await page.waitForTimeout(500), staff.pairCalls === calls),
  'scanned: the letters are in, nothing to type, and nothing is paired by itself',
)
await page.screenshot({ path: `${SHOTS}/t4-tvs-scanned-390.png` })
await form.getByLabel('Which room is the TV in?').selectOption({ label: '102' })
await press('Pair with Room 102')
await form.getByText('Room 102 has its TV').waitFor()
check(!page.url().includes('KMRTXH'), 'and the code leaves the address once used')

// The answer lost on a weak network: the room is looked at before saying it failed.
await page.goto(`${site.base}/tvs/?code=KMRTXH`)
staff.lose = true
await form.getByLabel('Which room is the TV in?').selectOption({ label: '201' })
await press('Pair with Room 201')
await form.getByText('Room 201 has its TV').waitFor()
check(
  !(await form.getByRole('alert').count()),
  'a lost answer is looked into, not called a failure',
)
// Other letters than the TV's: a way to type the right ones.
await page.goto(`${site.base}/tvs/?code=AAAAAA`)
await form.getByRole('button', { name: 'Not the same? Type them' }).click()
check(
  (await form.getByLabel('Code on the TV').inputValue()) === '',
  'letters that differ can be typed instead',
)
// The phone's own internet gone for 12 minutes: no TV is called off for it.
// (After 15 the page locks itself, which is right.)
await page.clock.install()
staff.dead = true
await page.clock.runFor(12 * 60_000)
check(
  (await tile(201).innerText()).includes('On') && !(await list.getByRole('alert').count()),
  'a phone with no internet does not call the TVs off',
)
staff.dead = false
staff.tv = { ...staff.tv, room_id: ROOMS[1].id }

// A room that has a TV already is asked about first.
await page.goto(`${site.base}/tvs/?code=KMRTXH`)
await form.getByLabel('Which room is the TV in?').selectOption({ label: '102 (has a TV)' })
await press('Pair with Room 102')
check(
  await asking(page).getByText('takes its place').isVisible(),
  'a second TV for a room asks first',
)
const before = staff.pairCalls
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(staff.pairCalls === before, 'Cancel changes nothing')
await press('Pair with Room 102')
await asking(page).getByRole('button', { name: 'Use this TV' }).click()
await form.getByText('Room 102 has its TV').waitFor()
check(staff.pairCalls === before + 1 && nudges.length === 1, 'Use this TV swaps them')

// Only the rooms still without one.
await list.getByLabel('Show').selectOption({ label: 'No TV (3)' })
check(
  (await tile(101).count()) === 1 && (await tile(102).count()) === 0,
  'Show: No TV leaves only the rooms still without one',
)

// Rubbish in the address is not taken for a code.
await page.goto(`${site.base}/tvs/?code=<b>1`)
await form.getByLabel('Code on the TV').waitFor()
check(
  (await form.getByLabel('Code on the TV').inputValue()) === '',
  'an address with no real code just shows the steps',
)

// ===== 5. A TV that is off, unpairing, and the "i" ============================
staff.tv.last_seen_at = new Date(Date.now() - 3 * 3600_000).toISOString()
await page.reload()
await tile(102).getByText('Off, 3 hours ago').waitFor()
check((await list.innerText()).includes('Off (1)'), 'a TV quiet for 3 hours says it is off')
await tile(102).click()
await page.screenshot({ path: `${SHOTS}/t5-tv-window-390.png` })
await asking(page).getByRole('button', { name: 'Unpair TV' }).click()
check(
  await asking(page).getByText('stops showing this room').isVisible(),
  'unpairing asks first, in the middle, and says what happens',
)
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!!staff.tv, 'Cancel keeps it')
await asking(page).getByRole('button', { name: 'Unpair TV' }).click()
await asking(page).getByRole('button', { name: 'Unpair TV' }).click()
await tile(102).getByText('No TV').waitFor()
check(!staff.tv && nudges.length === 2, 'Unpair TV frees the room, and the TV is told at once')
await page.getByRole('button', { name: 'About: Pairing a TV' }).click()
check(await asking(page).getByText('every 15 minutes').isVisible(), 'the "i" explains pairing')
await page.screenshot({ path: `${SHOTS}/t6-tvs-info-390.png` })
await asking(page).getByRole('button', { name: 'OK' }).click()
await page.goto(`${site.base}/rooms/`)
await page.getByRole('button', { name: 'About: A run of rooms' }).click()
check(await asking(page).getByText('from 101 to 120').isVisible(), 'and what a run of rooms is')
await page.screenshot({ path: `${SHOTS}/t7-run-info-390.png` })
await asking(page).getByRole('button', { name: 'OK' }).click()
await page.getByRole('button', { name: /^101/ }).click()
check(
  !(await page.getByRole('dialog').getByLabel('Code on the TV').count()),
  'the room window is about the room only',
)

// Front desk pairs no TVs, so the address sends them Home.
staff.role = 'front_desk'
await page.goto(`${site.base}/tvs/?code=KMRTXH`)
await page.waitForURL('**/home/')
check(true, 'front desk is sent Home')
staff.role = 'admin'

// A phone that is not signed in keeps the code through signing in.
const out = await browser.newContext({ viewport: { width: 390, height: 844 } })
await out.route(`${SUPA}/**`, supabase)
const fresh2 = await out.newPage()
await fresh2.goto(`${site.base}/tvs/?code=KMRTXH`)
await fresh2.waitForURL('**/sign-in/')
check(
  (await fresh2.evaluate(() => sessionStorage.getItem('amara-return-to'))) === '/tvs/?code=KMRTXH',
  'a phone not signed in comes back to the code afterwards',
)

// ===== 6. Widths ==============================================================
staff.tv = {
  room_id: room.id,
  paired_at: new Date().toISOString(),
  last_seen_at: new Date().toISOString(),
}
for (const width of [320, 390, 768, 1280]) {
  await page.setViewportSize({ width, height: 844 })
  await page.goto(`${site.base}/tvs/`)
  await list.waitFor()
  const spill = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  check(spill <= 0, `TVs fits a ${width} screen (${spill})`)
  if (width === 1280 || width === 320) {
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${SHOTS}/t8-tvs-${width}.png` })
  }
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('tv')
