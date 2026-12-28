// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv.mjs: pair a TV, from both ends, in a real browser.
 *
 * The TV end: the page gets a code, keeps its secret, shows the same code
 * after a reload, turns into the room once paired, starts again when its
 * secret is unknown, says it is connecting when the Worker is unreachable,
 * and fits a 720p, 1080p and 4K screen.
 *
 * The staff end: the room window refuses a short code without asking,
 * says a wrong code plainly, pairs a right one, marks the room, asks
 * before unpairing, and front desk only sees the state.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/tv.mjs [folder for screenshots]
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
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postDataJSON?.() ?? null
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: staff.role, venue: VENUE }])
  if (path === '/rest/v1/rooms') return json(route, [room])
  if (path === '/rest/v1/stays') return json(route, [])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, staff.tv ? [staff.tv] : [])
  if (path === '/rest/v1/rpc/pair_tv') {
    staff.pairCalls++
    if (body.p_code !== 'KMRTXH') return json(route, 'wrong_code')
    staff.tv = { room_id: room.id, paired_at: new Date().toISOString(), last_seen_at: null }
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

// ===== 3. The staff end ======================================================
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: 'Rooms', exact: true }).click()
await page.getByRole('button', { name: /101/ }).click()
const tvBox = page.getByRole('group', { name: 'TV' })
await tvBox.waitFor()
check((await tvBox.innerText()).includes('No TV yet'), 'a room with no TV says so')

await tvBox.getByLabel('Code on the TV').fill('KMR')
await tvBox.getByRole('button', { name: 'Pair a TV' }).click()
check((await tvBox.getByRole('alert').innerText()).includes('6 letters'), 'a short code is refused')
check(staff.pairCalls === 0, 'a short code never reaches the database')

await tvBox.getByLabel('Code on the TV').fill('abcdef')
check(
  (await tvBox.getByLabel('Code on the TV').inputValue()) === 'ABCDEF',
  'letters show in capitals as typed',
)
await tvBox.getByRole('button', { name: 'Pair a TV' }).click()
await tvBox.getByText('That code is not right').waitFor()
check(true, 'a wrong code is refused in plain words')
await page.screenshot({ path: `${SHOTS}/t3-room-tv-wrong.png` })

await tvBox.getByLabel('Code on the TV').fill('kmr txh')
await tvBox.getByLabel('Code on the TV').press('Enter')
await tvBox.getByText('TV paired. It shows this room').waitFor()
check(!!staff.tv, 'the right code pairs, typed loosely, with Enter')
await tvBox.getByText(/Paired a moment ago/).waitFor()
check(true, 'the window shows the TV is paired')
await page.keyboard.press('Escape')
check(
  (await page.getByRole('button', { name: /101/ }).innerText()).includes('TV paired'),
  'the room card says TV paired',
)

await page.getByRole('button', { name: /101/ }).click()
await tvBox.getByRole('button', { name: 'Unpair TV' }).click()
check(
  await asking(page).getByText('stops showing this room').isVisible(),
  'unpairing asks first, in the middle, and says what happens',
)
await page.screenshot({ path: `${SHOTS}/t4-room-tv-unpair.png` })
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!!staff.tv, 'Cancel changes nothing')
await tvBox.getByRole('button', { name: 'Unpair TV' }).click()
await asking(page).getByRole('button', { name: 'Unpair TV' }).click()
await tvBox.getByText('TV unpaired').waitFor()
check(!staff.tv, 'Unpair TV frees the room')

// Front desk sees the state only.
staff.role = 'front_desk'
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: 'Rooms', exact: true }).click()
await page.getByRole('button', { name: /101/ }).click()
await tvBox.waitFor()
check(
  (await tvBox.innerText()).includes('Someone with admin access pairs one') &&
    !(await tvBox.getByLabel('Code on the TV').isVisible()),
  'front desk cannot pair',
)

// The room window still fits a 320 screen with the TV part.
staff.role = 'admin'
await page.setViewportSize({ width: 320, height: 640 })
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: 'Rooms', exact: true }).click()
await page.getByRole('button', { name: /101/ }).click()
const dialog = await page.getByRole('dialog').boundingBox()
const pairBox = await tvBox.getByRole('button', { name: 'Pair a TV' }).boundingBox()
check(
  dialog.x >= 0 && dialog.x + dialog.width <= 320 && pairBox.x + pairBox.width <= 320,
  'the room window and its TV part fit a 320 screen',
)
const field = await tvBox.getByLabel('Code on the TV').boundingBox()
check(
  Math.abs(field.y - pairBox.y) < 1 && Math.abs(field.height - pairBox.height) < 1,
  `the code box and Pair a TV line up (${field.y},${field.height} / ${pairBox.y},${pairBox.height})`,
)
await tvBox.getByRole('button', { name: 'Pair a TV' }).scrollIntoViewIfNeeded()
await page.screenshot({ path: `${SHOTS}/t5-room-tv-320.png` })

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('tv')
