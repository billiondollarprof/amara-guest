// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/early.mjs: what staff need is loaded as soon as they sign in, so
 * each screen opens with it already there (request 30).
 *
 * How: sign in on Details, which loads none of the lists itself. Then make
 * the stand-in database slow (4 seconds a list) and move between screens.
 * Check-Ins, Rooms, the Gold List, In house and a restaurant's Menu must
 * show their rows at once, never "Loading", and the fresh copy must still
 * arrive and replace what was kept (a guest checked in meanwhile shows).
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/early.mjs
 */
import { SUPA, check, chromium, finish, serve, signedIn } from './lib.mjs'
import { newHotel, newRestaurant, rooms, stays } from './hotel.mjs'

const site = serve()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let slow = 0
const slowly = (answer) => async (route) => {
  if (slow && new URL(route.request().url()).pathname.startsWith('/rest/v1/')) await wait(slow)
  return answer(route)
}
const browser = await chromium.launch()
const errors = []

// ===== 1. A hotel ============================================================
const hotel = newHotel()
let context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, slowly(hotel.answer))
let page = await context.newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${site.base}/details/`)
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
await wait(1500)
slow = 4000
const quick = { timeout: 1200 }
const shown = async (where, locator) => {
  const ok = await locator
    .first()
    .waitFor(quick)
    .then(() => true)
    .catch(() => false)
  const loading = await page.getByText(/^Loading/).count()
  check(ok && loading === 0, `${where} opens with its rows already there`)
}
// By the bar, or by Home's big buttons for the places that live there. Never
// a reload: that would load the rows afresh.
const BIG = {
  'Check-Ins': 'Check a guest in',
  'Gold List': 'Gold List',
  Menu: 'The menu',
  Screens: 'Pair a screen',
}
const tab = async (label) => {
  const bar = page.locator('nav[aria-label="Screens"]:visible')
  if (!BIG[label]) return bar.getByRole('link', { name: label, exact: true }).click()
  await bar.getByRole('link', { name: 'Home', exact: true }).click()
  await page
    .getByRole('navigation', { name: 'Quick actions' })
    .getByRole('link', { name: BIG[label] })
    .click()
}

await tab('Check-Ins')
await shown('Check-Ins', page.getByText(stays[0].guest.name))
// A guest checked in elsewhere meanwhile: the fresh copy brings them in.
hotel.stays = [
  ...stays,
  {
    ...stays[0],
    id: 'early-new',
    room_id: rooms[7].id,
    guest: { ...stays[0].guest, name: 'Eno Test' },
  },
]
await page.getByText('Eno Test').first().waitFor({ timeout: 8000 })
check(true, 'the fresh copy still arrives and replaces what was kept')
await tab('Rooms')
await shown('Rooms', page.getByText(rooms[3].number, { exact: true }))
await tab('Gold List')
await shown('the Gold List', page.getByText('Efe Test'))
await tab('Home')
// Home shows three guests; Eno, the fourth, is counted under See all.
await shown('Home', page.getByText('and 1 more under See all'))
await page.getByRole('link', { name: 'See all' }).first().click()
await shown('In house', page.getByText('Eno Test'))
await context.close()

// ===== 2. A restaurant =======================================================
slow = 0
const restaurant = newRestaurant()
context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, slowly(restaurant.answer))
page = await context.newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.goto(`${site.base}/details/`)
await page.getByRole('heading', { level: 1, name: 'Details' }).waitFor()
await wait(1500)
slow = 4000
await tab('Menu')
await shown('the Menu', page.getByText('Chapman'))
await tab('Screens')
await shown('Screens', page.getByText('Main hall'))
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

await browser.close()
site.close()
finish('early')
