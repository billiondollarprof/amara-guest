// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/menu.mjs: the menu icon and what sits behind it (request 35),
 * Services (request 39) and Automations (request 40), in a real browser.
 *
 * Checks: the bottom holds Home, Check-Ins, In house, Rooms, Gold List (a
 * restaurant: Home, Menu, Screens), and Admin for admin access; the menu icon opens a list with who is
 * signed in, Requests, History, Private Opinions,
 * Lock screen and Sign out; Escape and a tap outside shut it; each item
 * lands on its screen; Lock screen asks for the PIN. Services: the owner
 * asks, Cancel sends nothing, a double tap sends once, the answer says
 * thank you; front desk sees who can ask and no Ask. Back (OPEN 59): none
 * on Home, to the page you came from, Home when opened first. Widths 320 to
 * 1920.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/menu.mjs [folder for screenshots]
 */
import {
  SUPA,
  check,
  chromium,
  finish,
  fromAdmin,
  fromMenu,
  json,
  serve,
  shotsFolder,
  signedIn,
  HOME_HEADING,
} from './lib.mjs'
import { newHotel, newRestaurant } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// ===== 1. The stand-in: the hotel, plus service_requests =====================
const hotel = newHotel()
const asked = []
let slow = 0
const answer = async (route) => {
  const req = route.request()
  const path = new URL(req.url()).pathname
  if (path === '/rest/v1/service_requests' && req.method() === 'POST') {
    if (slow) await wait(slow)
    const body = req.postDataJSON()
    const row = Array.isArray(body) ? body[0] : body
    if (hotel.role === 'front_desk') return json(route, { code: '42501', message: 'denied' }, 403)
    if (asked.some((a) => a.service === row.service))
      return json(route, { code: '23505', message: 'just_asked' }, 409)
    asked.push(row)
    return json(route, null, 201)
  }
  return hotel.answer(route)
}

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, answer)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false })
const menuButton = () => page.getByRole('button', { name: 'Menu', exact: true })
const menu = () => page.getByRole('menu', { name: 'Menu' })
const bottom = async () =>
  (await page.locator('nav[aria-label="Screens"]:visible').getByRole('link').allInnerTexts())
    .map((t) => t.trim())
    .join(',')

// ===== 2. As the owner ========================================================
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
check(
  (await bottom()) === 'Home,Check-Ins,In house,Rooms,Gold List,Admin',
  `the bottom holds the places used all day (${await bottom()})`,
)
check(
  (await page.getByRole('button', { name: 'Sign out' }).count()) === 0,
  'Sign out is not on the bar',
)
await menuButton().click()
const items = (await menu().getByRole('menuitem').allInnerTexts()).map((t) => t.trim()).join(',')
check(
  items === 'Requests,History,Private Opinions,Lock screen,Sign out',
  `the menu holds the rest, lock and sign out (${items})`,
)
check((await menu().innerText()).includes('Admin'), 'the menu says who is signed in')
check((await menuButton().getAttribute('aria-expanded')) === 'true', 'the button says it is open')
await shot('m1-menu-open')
await page.keyboard.press('Escape')
check((await menu().count()) === 0, 'Escape shuts the menu')
await menuButton().click()
await page.mouse.click(10, 500)
check((await menu().count()) === 0, 'a tap outside shuts the menu')

// Each item lands on its screen.
for (const [name, path] of [
  ['History', '/history/'],
  ['Private Opinions', '/opinions/'],
]) {
  await fromMenu(page, name)
  await page.getByRole('heading', { level: 1, name }).waitFor()
  check(page.url().endsWith(path), `${name} in the menu opens ${name}`)
  check((await menu().count()) === 0, `the menu shuts after ${name}`)
}
// What is set up sits in Admin, one tab each.
for (const name of ['Details', 'Removed', 'Automations', 'Services']) {
  await fromAdmin(page, name)
  check(page.url().endsWith(`?tab=${name.toLowerCase()}`), `${name} opens in Admin`)
}

// Services: each card offers the email, already written, to the right place.
const mail = page.getByRole('link', {
  name: 'Email services@amaraguest.com about your booking website',
})
const href = decodeURIComponent((await mail.getAttribute('href')) ?? '')
check(
  href.startsWith('mailto:services@amaraguest.com?subject=Your booking website: ') &&
    href.includes('Hello AmaraGuest team,') &&
    href.includes('the details and the cost') &&
    !/[\u2014]/.test(href),
  'each service offers services@amaraguest.com with the email written',
)
check(
  (await page.getByRole('link', { name: /^Email services@/ }).count()) ===
    (await page.getByRole('button', { name: /^Ask about/ }).count()),
  'every service has the email beside Ask',
)

// Services: Cancel sends nothing; a double tap sends once; thank you.
await page.getByRole('button', { name: 'Ask about your booking website' }).click()
await page.getByRole('button', { name: 'Cancel' }).click()
check(asked.length === 0, 'Cancel sends nothing')
await page.getByRole('button', { name: 'Ask about your booking website' }).click()
await page.getByLabel(/Anything we should know/).fill('About 40 rooms')
slow = 400
const send = page.getByRole('button', { name: 'Send request' })
await send.click()
await send.click({ force: true, timeout: 300 }).catch(() => {})
await page.getByText('Thank you. We have your request for your booking website').waitFor()
slow = 0
check(
  asked.length === 1 && asked[0].note === 'About 40 rooms',
  'a double tap sends one request, with the note',
)
await shot('m2-services')
await page.getByRole('button', { name: 'Ask about your booking website' }).click()
await page.getByRole('button', { name: 'Send request' }).click()
check(
  (await page.getByRole('alert').filter({ hasText: 'already' }).innerText()).includes(
    'We have that request already',
  ),
  'asking twice says it is already with us',
)

// Lock screen asks for the PIN.
await fromMenu(page, 'Lock screen')
await page.waitForURL('**/sign-in/')
// (The test's own sign in marks every fresh page unlocked, so reaching the
// sign in page is the proof here; sign-in.mjs walks the real unlock.)
check(true, 'Lock screen in the menu goes to the PIN')

// ===== 3. As front desk =======================================================
hotel.role = 'front_desk'
const desk = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(desk, site.base)
await desk.route(`${SUPA}/**`, answer)
const deskPage = await desk.newPage()
await deskPage.goto(`${site.base}/home/`)
await deskPage.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
await deskPage.getByRole('button', { name: 'Menu', exact: true }).click()
const deskItems = await deskPage.getByRole('menu', { name: 'Menu' }).innerText()
check(
  !deskItems.includes('Removed') && deskItems.includes('Front desk'),
  'front desk has no Removed in the menu',
)
await deskPage.getByRole('menuitem', { name: 'Services', exact: true }).click()
await deskPage.getByRole('heading', { level: 1, name: 'Services' }).waitFor()
check(
  (await deskPage.getByRole('button', { name: /^Ask about/ }).count()) === 0 &&
    (await deskPage.getByText('can ask for any of these').isVisible()),
  'front desk sees the services, who can ask, and no Ask',
)
await desk.close()
hotel.role = 'admin'

// ===== 4. A restaurant ========================================================
const restaurant = newRestaurant()
const eats = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(eats, site.base)
await eats.route(`${SUPA}/**`, restaurant.answer)
const eatsPage = await eats.newPage()
await eatsPage.goto(`${site.base}/home/`)
await eatsPage.getByRole('heading', { level: 1 }).waitFor()
const eatsBottom = (
  await eatsPage.locator('nav[aria-label="Screens"]:visible').getByRole('link').allInnerTexts()
)
  .map((t) => t.trim())
  .join(',')
check(
  eatsBottom === 'Home,Menu,Screens,Admin',
  `a restaurant's bottom is Home, Menu, Screens (${eatsBottom})`,
)
await eats.close()

// ===== 5. Back (OPEN 59): to the page you came from ===========================
const backCtx = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(backCtx, site.base)
await backCtx.route(`${SUPA}/**`, answer)
const nav = await backCtx.newPage()
const back = () => nav.getByRole('button', { name: 'Back', exact: true })
await nav.goto(`${site.base}/home/`)
await nav.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
check((await back().count()) === 0, 'Home has no Back')
await nav
  .getByRole('navigation', { name: 'Screens' })
  .first()
  .getByRole('link', { name: 'Rooms' })
  .click()
await nav.waitForURL(/\/rooms\/$/)
await nav
  .getByRole('navigation', { name: 'Screens' })
  .first()
  .getByRole('link', { name: 'In house' })
  .click()
await nav.waitForURL(/\/in-house\/$/)
await back().click()
await nav.waitForURL(/\/rooms\/$/)
check(true, 'Back from In house returns to Rooms, where it came from (not Home)')
await back().click()
await nav.waitForURL(/\/home\/$/)
check(true, 'Back again returns to Home')
// A screen opened first, from a link or a refresh, goes Home.
await nav.goto(`${site.base}/details/`)
await back().waitFor()
await back().click()
await nav.waitForURL(/\/home\/$/)
check(true, 'Back on a screen opened first goes Home, never out of the app')
const b = await (await nav.goto(`${site.base}/rooms/`), back()).boundingBox()
check(b && b.width <= 44 && b.x < 20, `Back is a slim arrow at the corner (${b?.x}, ${b?.width})`)
await nav.screenshot({ path: `${SHOTS}/m4-back-390.png` })
await backCtx.close()

// ===== 6. Widths ==============================================================
const fresh = await browser.newContext()
await signedIn(fresh, site.base)
await fresh.route(`${SUPA}/**`, answer)
const wide = await fresh.newPage()
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await wide.setViewportSize({ width, height: 800 })
  await wide.goto(`${site.base}/home/`)
  await wide.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
  await wide.getByRole('button', { name: 'Menu', exact: true }).click()
  const box = await wide.getByRole('menu', { name: 'Menu' }).boundingBox()
  check(box && box.x >= 0 && box.x + box.width <= width, `the menu fits at ${width}`)
  const scroll = await wide.evaluate(() => document.documentElement.scrollWidth)
  check(scroll <= width, `no sideways scroll at ${width} (${scroll})`)
  if (width === 1280) await wide.screenshot({ path: `${SHOTS}/m3-desktop.png` })
}
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

await browser.close()
site.close()
finish('menu')
