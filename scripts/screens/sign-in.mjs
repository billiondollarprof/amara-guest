// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/sign-in.mjs: use the sign in screens in a real browser, as a
 * person would, with Supabase's answers stood in, then take screenshots.
 *
 * Why: the database side is tested on Supabase itself (supabase/tests).
 * This checks the screens: every step, every button, a refresh at each
 * step, wrong codes and PINs, the lock after 15 minutes, sign out.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/sign-in.mjs [folder for screenshots]
 * Uses the Playwright already on the machine.
 */
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { join, extname } from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const OUT = new URL('../../web/out/', import.meta.url).pathname
const SHOTS = process.argv[2] || '/tmp/amara-shots'
mkdirSync(SHOTS, { recursive: true })
const SUPA = 'https://nohdmnlvvadxcrfmyomi.supabase.co'
let failures = 0
const check = (ok, what) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${what}`)
  if (!ok) failures++
}

// ===== 1. Serve the built site, as Cloudflare does ===========================
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
}
const server = createServer((req, res) => {
  let path = join(OUT, decodeURIComponent(req.url.split('?')[0]))
  if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html')
  if (!existsSync(path)) path = join(OUT, '404.html')
  res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' })
  res.end(readFileSync(path))
}).listen(0)
const BASE = `http://127.0.0.1:${server.address().port}`

// ===== 2. A stand-in Supabase ================================================
const db = { pin: null, fails: 0, codesSent: 0 }
const USER = {
  id: '00000000-0000-0000-0000-0000000000a1',
  email: 'desk@hotel.test',
  aud: 'authenticated',
  role: 'authenticated',
}
function token() {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: USER.id, email: USER.email, exp: now + 3600, role: 'authenticated', amr: [{ method: 'otp', timestamp: now }] })}.sig`
}
async function supabase(route) {
  const url = new URL(route.request().url())
  const body = route.request().postDataJSON?.() ?? {}
  const json = (data, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
  if (url.pathname === '/auth/v1/otp') {
    db.codesSent++
    return json({})
  }
  if (url.pathname === '/auth/v1/verify') {
    if (body.token !== '123456')
      return json(
        { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' },
        403,
      )
    return json({
      access_token: token(),
      refresh_token: 'r1',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: 'bearer',
      user: USER,
    })
  }
  if (url.pathname === '/auth/v1/user') return json(USER)
  if (url.pathname === '/rest/v1/venue_members') return json([])
  if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204 })
  if (url.pathname === '/rest/v1/rpc/my_pin_state')
    return json(db.pin === null ? 'none' : db.fails >= 5 ? 'locked' : 'set')
  if (url.pathname === '/rest/v1/rpc/set_my_pin') {
    db.pin = body.p_pin
    db.fails = 0
    return route.fulfill({ status: 204 })
  }
  if (url.pathname === '/rest/v1/rpc/check_my_pin') {
    if (db.fails >= 5) return json('locked')
    if (body.p_pin === db.pin) {
      db.fails = 0
      return json('ok')
    }
    db.fails++
    return json(db.fails >= 5 ? 'locked' : 'wrong')
  }
  return json({ message: `not stood in: ${url.pathname}` }, 404)
}

// ===== 3. Use it =============================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 800 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
await page.route(`${SUPA}/**`, supabase)
// The heading once it has settled: while the app looks, it says "One moment",
// and a busy machine shows that for longer (found 2026-12-22).
const title = async () => {
  await page
    .waitForFunction(() => {
      const h = document.querySelector('h1')
      return h && h.innerText !== 'One moment'
    })
    .catch(() => {})
  return page.locator('h1').innerText()
}
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })

await page.goto(`${BASE}/home/`)
await page.waitForURL('**/sign-in/')
check((await title()) === 'Sign in', 'home without sign in goes to Sign in')
await shot('1-email')

await page.getByLabel('Your work email').fill('not an email')
await page.getByRole('button', { name: 'Send me a code' }).click()
check(
  await page
    .locator('main [role=alert]')
    .innerText()
    .then((t) => t.includes('check the email')),
  'a bad email is refused in plain words',
)
check(db.codesSent === 0, 'no code sent for a bad email')

await page.getByLabel('Your work email').fill('  Desk@Hotel.TEST ')
await page.getByRole('button', { name: 'Send me a code' }).click()
await page.getByText('We sent a code to').waitFor()
check(await page.getByText('desk@hotel.test').isVisible(), 'the email is tidied and shown back')
check(
  await page.getByRole('button', { name: /Send a new code in/ }).isDisabled(),
  'a new code waits 60 seconds',
)
await shot('2-code')

await page.getByLabel('The code from the email').pressSequentially('11a1111')
check(
  await page
    .locator('main [role=alert]')
    .innerText()
    .then((t) => t.includes('did not work')),
  'a wrong code is refused, letters ignored',
)
await page.getByLabel('The code from the email').fill('123456')
await page.getByRole('heading', { name: 'Choose your PIN' }).waitFor()
check(true, 'the right code goes to Choose your PIN')
await shot('3-choose-pin')

await page.reload()
await page.getByRole('heading', { name: 'Choose your PIN' }).waitFor()
check(true, 'a refresh keeps Choose your PIN')

await page.getByLabel('New PIN', { exact: true }).fill('2580')
await page.getByLabel('New PIN again').fill('1111')
check(
  await page
    .locator('main [role=alert]')
    .innerText()
    .then((t) => t.includes('different')),
  'two different PINs are refused',
)
await page.getByLabel('New PIN', { exact: true }).fill('2580')
await page.getByLabel('New PIN again').fill('2580')
await page.waitForURL('**/home/')
check(db.pin === '2580', 'the PIN was saved')
check((await title()) === 'Set up your venue', 'signed in, a new owner lands on Set up your venue')
await shot('4-home')

await page.reload()
check((await title()) === 'Set up your venue', 'a refresh stays signed in and unlocked')

await page.getByRole('button', { name: 'Lock' }).click()
await page.waitForURL('**/sign-in/')
// The address changes before the page draws: wait for the heading.
await page
  .getByRole('heading', { name: 'Welcome back' })
  .waitFor({ timeout: 5000 })
  .catch(() => {})
check((await title()) === 'Welcome back', 'Lock asks for the PIN')
await page.getByLabel('Your PIN').fill('0000')
check(
  await page
    .locator('main [role=alert]')
    .innerText()
    .then((t) => t.includes('not right')),
  'a wrong PIN is refused',
)
check(!(await page.getByLabel('Your PIN').inputValue()), 'the PIN box clears after a wrong try')
await shot('5-unlock')
// Laid out as Rhema's lock card: the logo centred over the card; Unlock
// waits for 4 digits; Forgot PIN? and Not you? Sign out are there.
const centreOf = async (loc) => {
  const b = await loc.boundingBox()
  return b.x + b.width / 2
}
const mid = await centreOf(page.locator('main section'))
check(
  Math.abs((await centreOf(page.getByRole('img', { name: 'AmaraGuest' }))) - mid) < 2,
  'the logo is centred at the top of the card',
)
await page.getByLabel('Your PIN').fill('258')
check(await page.getByRole('button', { name: 'Unlock' }).isDisabled(), 'Unlock waits for 4 digits')
check(
  (await page.getByRole('button', { name: 'Forgot PIN?' }).count()) === 1 &&
    (await page.getByRole('button', { name: 'Not you? Sign out' }).count()) === 1,
  'Forgot PIN? and Not you? Sign out are under Unlock',
)
await page.getByRole('button', { name: 'Forgot PIN?' }).click()
await page.getByRole('heading', { name: 'Confirm it is you' }).waitFor()
check(true, 'Forgot PIN? asks to confirm by email')
await page.getByRole('button', { name: 'Back to my PIN' }).click()
await page.getByLabel('Your PIN').waitFor()
check(true, 'Back to my PIN returns to the PIN boxes')
await page.getByLabel('Your PIN').fill('2580')
await page.waitForURL('**/home/')
check(true, 'the right PIN unlocks')

// After the PIN, back to the screen the person was on, not always Home.
await page.goto(`${BASE}/rooms/?from=test`)
await page.getByRole('button', { name: 'Lock' }).click()
await page.waitForURL('**/sign-in/')
await page.getByLabel('Your PIN').fill('2580')
await page.waitForURL('**/rooms/?from=test')
check(true, 'unlocking goes back to the screen it locked on')

// 15 minutes without use: move the last use, and the sign in itself, back.
async function ageSession(minutes) {
  await page.evaluate((minutes) => {
    const then = Date.now() - minutes * 60 * 1000
    localStorage.setItem('amara-guest-last-use', String(then))
    const saved = JSON.parse(localStorage.getItem('amara-guest-auth'))
    const [head, claims, sig] = saved.access_token.split('.')
    const body = JSON.parse(atob(claims.replace(/-/g, '+').replace(/_/g, '/')))
    body.amr = [{ method: 'otp', timestamp: Math.floor(then / 1000) - 60 }]
    saved.access_token = [head, btoa(JSON.stringify(body)).replace(/=+$/, ''), sig].join('.')
    localStorage.setItem('amara-guest-auth', JSON.stringify(saved))
  }, minutes)
}
await ageSession(16)
await page.reload()
await page.waitForURL('**/sign-in/')
check((await title()) === 'Welcome back', 'locks after 15 minutes without use')

// A new tab asks for the PIN.
const other = await context.newPage()
await other.route(`${SUPA}/**`, supabase)
await other.goto(`${BASE}/home/`)
await other.waitForURL('**/sign-in/')
// The heading can still be the loading one at the moment the address
// changes, so wait for it to settle; the check is still that it says Unlock.
const firstHeading = await other.locator('h1').innerText()
const unlocks = await other
  .getByRole('heading', { level: 1, name: 'Welcome back', exact: true })
  .waitFor({ timeout: 5000 })
  .then(() => true)
  .catch(() => false)
check(unlocks, `a new tab asks for the PIN (first showed "${firstHeading}")`)
await other.close()

// Five wrong PINs lock it; an email code then lets a new PIN be chosen.
for (let i = 0; i < 5; i++) await page.getByLabel('Your PIN').fill('9999')
await page.getByRole('heading', { name: 'Confirm it is you' }).waitFor()
check(true, '5 wrong PINs ask to confirm by email')
check(
  (await page.getByRole('button', { name: 'Back to my PIN' }).count()) === 0,
  'a PIN locked by 5 wrong tries has no way back but the email code',
)
await shot('6-confirm')
await page.getByRole('button', { name: 'Send me a code' }).click()
await page.getByLabel('The code from the email').fill('123456')
await page.getByRole('heading', { name: 'Choose your PIN' }).waitFor()
check(true, 'after the email code, a new PIN')
await page.getByLabel('New PIN', { exact: true }).fill('4826')
await page.getByLabel('New PIN again').fill('4826')
// The 15 minute lock above happened on Rooms, so it goes back there.
await page.waitForURL('**/rooms/?from=test')
check(db.pin === '4826' && db.fails === 0, 'the new PIN is saved and the lock cleared')

// A day away signs out.
await ageSession(25 * 60)
await page.reload()
await page.waitForURL('**/sign-in/')
check((await title()) === 'Sign in', 'a day away signs out')
console.log(
  'DEBUG',
  await page.locator('main').innerText(),
  await page.evaluate(() => localStorage.getItem('amara-guest-last-use')),
)
check(
  await page
    .getByText('signed out after a day away')
    .waitFor({ timeout: 5000 })
    .then(
      () => true,
      () => false,
    ),
  'and says why',
)

// Sign out from home.
await page.getByLabel('Your work email').fill('desk@hotel.test')
await page.getByRole('button', { name: 'Send me a code' }).click()
await page.getByLabel('The code from the email').fill('123456')
await page.getByLabel('Your PIN').waitFor()
await page.getByLabel('Your PIN').fill('4826')
// Signed out on Rooms after a day away, so signing back in returns there.
await page.waitForURL('**/rooms/?from=test')
check(true, 'signing back in returns to the screen it left')
await page.goto(`${BASE}/home/`)
await page.getByRole('button', { name: 'Sign out' }).click()
await page.waitForURL('**/sign-in/')
await page.reload()
check((await title()) === 'Sign in', 'Sign out stays signed out after a refresh')

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 4. Widths: nothing wider than the screen ==============================
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 800 })
  await page.goto(`${BASE}/sign-in/`)
  await page.locator('h1').waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
}
await page.setViewportSize({ width: 1280, height: 800 })
await shot('7-desktop')

await browser.close()
server.close()
console.log(failures ? `${failures} failed` : 'every sign in check passed')
process.exit(failures ? 1 : 0)
