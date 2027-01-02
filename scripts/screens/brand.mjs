// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/brand.mjs: the AmaraGuest logo, its breathing opening screen and
 * the tab icon, in a real browser (OPEN.md 50 and 51).
 *
 * Checks: the tab is called AmaraGuest and carries its icons; the mark
 * carries its green disc and its double gold ring, thick outside and
 * fine inside; the
 * opening screen shows the mark alone, breathing, then gives way to the
 * app; it keeps still for a device asking for less motion; the top bar
 * and sign in show the mark alone; the landing page shows the mark with
 * the name under it, as wide as the mark and on its centre; the TV shows
 * the mark; the top bar is glass and the menu tray
 * solid ivory; no "Amara Guest" left on any screen a person reads; no
 * sideways scroll at 320.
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
check((await page.title()) === 'AmaraGuest', 'the tab is called AmaraGuest')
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
const word = page.getByRole('img', { name: 'AmaraGuest', exact: true })
check((await word.count()) === 1, 'the landing page shows the logo')
// The name sits beside the mark on one midline: amara small and milk, GUEST in
// capitals and gold (Anthony, 2027-01-02).
const fit = await word.evaluate((el) => {
  const mark = el.querySelector('svg').getBoundingClientRect()
  const text = el.querySelector(':scope > span')
  const name = text.getBoundingClientRect()
  const gold = getComputedStyle(text.querySelector('em'))
  return {
    words: text.textContent,
    beside: name.left - mark.right,
    middle: Math.abs(name.top + name.height / 2 - (mark.top + mark.height / 2)),
    milk: getComputedStyle(text).color,
    gold: gold.backgroundImage + gold.color,
  }
})
check(fit.words === 'amaraGUEST', `the name reads amaraGUEST (${fit.words})`)
check(fit.beside >= 4 && fit.beside <= 20, `the name is beside the mark (${fit.beside})`)
check(fit.middle <= 2.5, `the name and the mark share a midline (${fit.middle})`)
check(!fit.gold.endsWith(fit.milk) || fit.gold.includes('gradient'), 'GUEST is gold, amara is not')
// The mark's double gold ring: a thick ring outside, a fine one inside.
const rings = await word.evaluate((el) =>
  [...el.querySelectorAll('svg > circle')].map((c) => ({
    r: Number(c.getAttribute('r')),
    w: Number(c.getAttribute('stroke-width')),
    disc: (c.getAttribute('fill') ?? '').startsWith('url('),
  })),
)
const ringsOnly = rings.filter((c) => !c.disc)
check(
  ringsOnly.length === 2 && ringsOnly[0].r > ringsOnly[1].r && ringsOnly[0].w > ringsOnly[1].w * 2,
  'the mark has its double ring, thick outside and fine inside',
)
check(
  rings.length === 3 && rings[0].disc && rings[0].r >= ringsOnly[0].r,
  'the mark sits on its own green disc, as wide as the ring',
)
await page.screenshot({ path: `${SHOTS}/brand-1-landing.png` })

// ===== 2. Sign in ============================================================
await page.goto(`${site.base}/sign-in/`)
await page.getByRole('heading', { name: 'Sign in' }).waitFor()
const signLogo = page.getByRole('img', { name: 'AmaraGuest' })
check((await signLogo.count()) === 1, 'sign in shows the logo')
check(
  (await signLogo.evaluate((el) => el.tagName.toLowerCase())) === 'svg',
  'sign in shows the mark alone, no name under it',
)
check(
  (await page.locator('body').innerText()).includes('AmaraGuest, by StellaXafe'),
  'the footer says AmaraGuest',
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
const boot = p2.getByRole('status', { name: /AmaraGuest\. Opening your venue/ })
await boot.waitFor()
const moving = await p2.evaluate(() =>
  [...document.querySelectorAll('[role=status] *')].some((el) =>
    getComputedStyle(el).animationName.includes('glow'),
  ),
)
check(moving, 'the mark breathes while the venue opens')
check((await boot.locator('svg').count()) === 1, 'the opening screen shows Amara’s mark')
check(
  (await boot.locator('svg > circle').count()) === 3,
  'the opening mark carries its green disc and double gold ring',
)
check(
  !(await boot.innerText()).includes('AmaraGuest'),
  'the opening screen shows the mark alone, no name',
)
await p2.waitForTimeout(1100)
await p2.screenshot({ path: `${SHOTS}/brand-3-opening.png` })
release()
hold = null
await boot.waitFor({ state: 'detached' })
const bar = p2.getByRole('banner')
await p2.setViewportSize({ width: 1280, height: 800 })
check(
  (await bar.getByRole('img', { name: 'AmaraGuest' }).count()) === 1 &&
    !(await bar.innerText()).includes('AmaraGuest'),
  'the top bar shows the mark alone, no name beside it',
)
await p2.screenshot({ path: `${SHOTS}/brand-3b-desktop.png` })
await p2.setViewportSize({ width: 390, height: 844 })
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
check((await p4.getByRole('img', { name: 'AmaraGuest' }).count()) >= 1, 'the TV shows the logo')
check(
  (await p4.locator('body').innerText()).includes('open AmaraGuest, press Pair a TV'),
  'the TV says AmaraGuest',
)
await p4.screenshot({ path: `${SHOTS}/brand-6-tv.png` })

check(errors.length === 0, `no page errors (${errors.join('; ')})`)
await browser.close()
site.close()
finish('brand')
