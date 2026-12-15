// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/brand.mjs: Amara's logo, its breathing opening screen and the
 * tab icon, in a real browser (OPEN.md 50).
 *
 * Checks: the tab is called Amara and carries Amara's icons; the opening
 * screen shows the mark breathing in its gold ring and the name, then gives
 * way to the app; it keeps still for a device asking for less motion; the
 * top bar shows the mark and "Amara"; sign in, the landing page and the TV
 * show the logo; the menu tray and the windows are glass; no "Amara Guest"
 * left on any screen a person reads; no sideways scroll at 320.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/brand.mjs [folder for screenshots]
 */
import { SUPA, check, chromium, finish, json, serve, shotsFolder, signedIn } from './lib.mjs'
import { newHotel } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const hotel = newHotel()
let hold = null
async function supabase(route) {
  const path = new URL(route.request().url()).pathname
  if (path === '/rest/v1/venue_members' && hold) await hold
  return hotel.answer(route)
}

const browser = await chromium.launch()
const errors = []

// ===== 1. The tab, and the landing page ======================================
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
const page = await context.newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${site.base}/`)
check((await page.title()) === 'Amara', 'the tab is called Amara')
const icons = await page.$$eval('link[rel=icon]', (l) => l.map((x) => x.getAttribute('href')))
check(icons.includes('/favicon.ico') && icons.includes('/icon.svg'), 'the tab carries Amara’s icon')
for (const file of [
  '/favicon.ico',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/manifest.webmanifest',
]) {
  const res = await page.request.get(`${site.base}${file}`)
  check(res.ok() && (await res.body()).length > 100, `${file} is served`)
}
check(
  (await page.getByRole('img', { name: 'Amara' }).count()) === 1,
  'the landing page shows the logo',
)
await page.screenshot({ path: `${SHOTS}/brand-1-landing.png` })

// ===== 2. Sign in ============================================================
await page.goto(`${site.base}/sign-in/`)
await page.getByRole('heading', { name: 'Sign in' }).waitFor()
check((await page.getByRole('img', { name: 'Amara' }).count()) === 1, 'sign in shows the logo')
check(
  (await page.locator('body').innerText()).includes('Amara, by StellaXafe'),
  'the footer says Amara',
)
await page.screenshot({ path: `${SHOTS}/brand-2-sign-in.png` })
await context.close()

// ===== 3. The opening screen, then the app ===================================
const app = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(app, site.base)
await app.route(`${SUPA}/**`, supabase)
const p2 = await app.newPage()
p2.on('pageerror', (e) => errors.push(e.message))
let release
hold = new Promise((r) => (release = r))
await p2.goto(`${site.base}/home/`)
const boot = p2.getByRole('status', { name: /Amara\. Opening your venue/ })
await boot.waitFor()
const moving = await p2.evaluate(() =>
  [...document.querySelectorAll('[role=status] *')].some((el) =>
    getComputedStyle(el).animationName.includes('glow'),
  ),
)
check(moving, 'the mark breathes in its gold ring while the venue opens')
check((await boot.locator('svg').count()) === 1, 'the opening screen shows Amara’s mark')
await p2.waitForTimeout(1100)
await p2.screenshot({ path: `${SHOTS}/brand-3-opening.png` })
release()
hold = null
await boot.waitFor({ state: 'detached' })
const bar = p2.getByRole('banner')
await p2.setViewportSize({ width: 1280, height: 800 })
check((await bar.innerText()).startsWith('Amara'), 'the top bar says Amara on a wider screen')
await p2.screenshot({ path: `${SHOTS}/brand-3b-desktop.png` })
await p2.setViewportSize({ width: 390, height: 844 })
check((await bar.locator('svg').first().count()) === 1, 'the top bar shows the mark')
check(
  (await bar.evaluate((el) => getComputedStyle(el).backdropFilter)).includes('blur'),
  'the top bar is glass',
)
await p2.getByRole('button', { name: 'Menu', exact: true }).click()
check(
  await p2
    .locator('#more-menu')
    .evaluate((el) => getComputedStyle(el).backgroundImage.includes('255, 255, 255)')),
  'the menu tray is solid ivory, so its words read clearly',
)
await p2.screenshot({ path: `${SHOTS}/brand-4-menu.png` })
await p2.keyboard.press('Escape')
for (const path of ['/home/', '/rooms/', '/details/', '/check-ins/']) {
  await p2.goto(`${site.base}${path}`)
  await p2.locator('main').waitFor()
  await p2.waitForTimeout(300)
  check(
    !(await p2.locator('body').innerText()).includes('Amara Guest'),
    `${path} never says Amara Guest`,
  )
}
await p2.setViewportSize({ width: 320, height: 700 })
check(
  !(await p2.evaluate(() => document.documentElement.scrollWidth > innerWidth)),
  'no sideways scroll at 320',
)
await p2.goto(`${site.base}/details/`)
await p2.locator('main section').first().waitFor()
await p2.setViewportSize({ width: 390, height: 844 })
await p2.screenshot({ path: `${SHOTS}/brand-5-details.png` })

// Less motion: the mark keeps still.
const still = await browser.newContext({
  viewport: { width: 390, height: 844 },
  reducedMotion: 'reduce',
})
await signedIn(still, site.base)
await still.route(`${SUPA}/**`, supabase)
const p3 = await still.newPage()
hold = new Promise((r) => (release = r))
await p3.goto(`${site.base}/home/`)
await p3.getByRole('status', { name: /Opening your venue/ }).waitFor()
const calm = await p3.evaluate(() =>
  [...document.querySelectorAll('[role=status] *')].every(
    (el) => getComputedStyle(el).animationName === 'none',
  ),
)
check(calm, 'with less motion asked for, nothing moves')
release()
hold = null

// ===== 4. The TV =============================================================
const tv = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
await tv.route(`${site.base}/api/**`, (route) =>
  route.request().url().includes('/api/tv/pair/start')
    ? json(route, { code: 'KESTRA', token: 'a'.repeat(64), expires_in: 600 })
    : json(route, { state: 'waiting' }),
)
const p4 = await tv.newPage()
p4.on('pageerror', (e) => errors.push(e.message))
await p4.goto(`${site.base}/tv/`)
await p4.getByRole('heading', { name: 'Pair this TV' }).waitFor()
check((await p4.getByRole('img', { name: 'Amara' }).count()) >= 1, 'the TV shows the logo')
check((await p4.locator('body').innerText()).includes('In Amara, open Rooms'), 'the TV says Amara')
await p4.screenshot({ path: `${SHOTS}/brand-6-tv.png` })

check(errors.length === 0, `no page errors (${errors.join('; ')})`)
await browser.close()
site.close()
finish('brand')
