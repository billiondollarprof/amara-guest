// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/staff-requests.mjs: Requests from the Concierge on the TVs, for
 * staff (BUILD 4.2), and the Concierge ticks in Details, as the people who
 * use them, in a real browser.
 *
 * Checks: Requests is first behind the menu for admin and manager, a main
 * button for front desk, kitchen, bar and housekeeping, and not at a
 * restaurant (nor by address); waiting
 * ones first, oldest at the top, in plain words with the room; Done marks
 * once on a double tap, moves it to Done, and stays done after a refresh;
 * a refusal reads in plain words; a request already waiting when the app
 * opens makes no sound; a new one, on any screen, chimes and shows a
 * banner naming the room, and Open lands on Requests; Details
 * ticks: the owner takes items off and saves exactly those, front desk
 * sees them read only; nothing slides sideways at 320. Made up rooms only.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/staff-requests.mjs [folder for screenshots]
 */
import {
  asking,
  SUPA,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'
import { VENUE, newHotel, newRestaurant, rooms } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const hotel = newHotel()
const at = (m) => new Date(Date.now() - m * 60_000).toISOString()
const room = (i) => ({ number: rooms[i].number, name: null })
const fresh = () => [
  { id: 'r-new', kind: 'towels', choice: null, asked_at: at(2), done_at: null, room: room(0) },
  { id: 'r-old', kind: 'wake_up', choice: '06:30', asked_at: at(40), done_at: null, room: room(1) },
  { id: 'r-done', kind: 'taxi', choice: '30', asked_at: at(90), done_at: at(80), room: room(2) },
]
const db = { requests: fresh(), marks: 0, refuse: false, slow: 0, saved: null }
const waiting = () => db.requests.filter((r) => !r.done_at)
async function supabase(route) {
  const request = route.request()
  const url = new URL(request.url())
  if (url.pathname === '/rest/v1/concierge_requests') {
    // The frame asks for the waiting ones only, newest first, up to the
    // limit it gives (lib/requests/waiting.tsx).
    if (url.searchParams.get('done_at') === 'is.null') {
      const list = waiting().sort((a, b) => b.asked_at.localeCompare(a.asked_at))
      const limit = Number(url.searchParams.get('limit') ?? list.length)
      const shown = list.slice(0, limit)
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'access-control-expose-headers': 'content-range',
          'content-range': `0-${Math.max(0, shown.length - 1)}/${list.length}`,
        },
        body: JSON.stringify(shown),
      })
    }
    return json(route, db.requests)
  }
  if (url.pathname === '/rest/v1/rpc/concierge_done') {
    db.marks++
    if (db.slow) await new Promise((r) => setTimeout(r, db.slow))
    if (db.refuse)
      return json(route, { code: '42501', message: 'You cannot mark this request' }, 403)
    const r = db.requests.find((x) => x.id === request.postDataJSON().p_request_id)
    if (r && !r.done_at) r.done_at = new Date().toISOString()
    return json(route, r?.done_at)
  }
  if (url.pathname === '/rest/v1/venues' && request.method() === 'PATCH') {
    db.saved = request.postDataJSON()
    return json(route, { ...VENUE, ...db.saved })
  }
  return hotel.answer(route)
}

const browser = await chromium.launch()
const errors = []
async function open(role, width = 390, answer = supabase) {
  hotel.role = role
  const context = await browser.newContext({ viewport: { width, height: 844 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, answer)
  // Count the chimes: each one makes two tones.
  await context.addInitScript(() => {
    window.__tones = 0
    const make = AudioContext.prototype.createOscillator
    AudioContext.prototype.createOscillator = function () {
      window.__tones++
      return make.call(this)
    }
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return { context, page }
}
const cards = (page) => page.locator('section[aria-label="Requests"] > ul > li')
const menuItems = async (page) => {
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  const items = await page.getByRole('menuitem').allInnerTexts()
  await page.keyboard.press('Escape')
  return items.map((t) => t.trim())
}

// ===== 1. Who finds Requests =================================================
// Admins and managers watch: Requests is on their bar (2026-12-23). Those who do
// the requests have it as a main button instead (Home, or along the bottom),
// and not behind the menu (Anthony, 2026-12-21).
for (const role of ['admin', 'manager']) {
  const { context, page } = await open(role)
  await page.goto(`${site.base}/home/`)
  await page.getByRole('button', { name: 'Menu', exact: true }).waitFor()
  check(
    (await page
      .locator('nav[aria-label="Screens"]:visible')
      .getByRole('link', { name: 'Requests' })
      .count()) === 1,
    `${role} finds Requests on the bar`,
  )
  check(!(await menuItems(page)).includes('Requests'), `${role} has it in one place only`)
  await context.close()
}
for (const role of ['front_desk', 'housekeeping', 'kitchen', 'bar']) {
  const { context, page } = await open(role)
  await page.goto(`${site.base}/home/`)
  await page.getByRole('button', { name: 'Menu', exact: true }).waitFor()
  check(!(await menuItems(page)).includes('Requests'), `${role} has no Requests behind the menu`)
  const main = page
    .getByRole('navigation', { name: 'Quick actions' })
    .or(page.locator('nav[aria-label="Screens"]:visible'))
    .getByRole('link', { name: /^Requests/ })
  check((await main.count()) >= 1, `${role} has Requests as a main button`)
  await context.close()
}
{
  const r = newRestaurant()
  const { context, page } = await open('admin', 390, (route) => r.answer(route))
  await page.goto(`${site.base}/home/`)
  await page.getByRole('button', { name: 'Menu', exact: true }).waitFor()
  check(!(await menuItems(page)).includes('Requests'), 'a restaurant has no Requests')
  await page.goto(`${site.base}/requests/`)
  await page.waitForURL(/\/home\/$/)
  check(true, 'a restaurant sent to /requests/ lands on Home')
  await context.close()
}

// ===== 2. The list, and Done =================================================
let { context, page } = await open('front_desk')
await page.goto(`${site.base}/home/`)
await page
  .getByRole('navigation', { name: 'Quick actions' })
  .getByRole('link', { name: /^Requests/ })
  .click()
await page.getByRole('heading', { name: 'Requests', level: 1 }).waitFor()
await cards(page).first().waitFor()
const first = await cards(page).nth(0).innerText()
const second = await cards(page).nth(1).innerText()
check(
  first.includes(`Room ${rooms[1].number}`) && first.includes('Wake up call, 6:30 am'),
  `the oldest waiting comes first, in plain words (${first.split('\n').join(' / ')})`,
)
check(
  second.includes('Fresh towels') && /2 minutes ago/.test(second),
  'then the newer one, with how long ago',
)
check((await cards(page).count()) === 2, 'Waiting shows the two waiting only')
check(!(await page.locator('main').innerText()).match(/\+234|Test/), 'no guest name or phone')
await page.screenshot({ path: `${SHOTS}/rq-1-waiting-390.png`, fullPage: true })

await cards(page).first().getByRole('button', { name: /^Done/ }).click()
check(
  (await asking(page).innerText()).includes('done?'),
  'Done asks first, in the middle, naming the request',
)
await page.screenshot({ path: `${SHOTS}/rq-1b-done-asks-390.png` })
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(db.marks === 0, 'Cancel marks nothing')
db.slow = 400
await cards(page).first().getByRole('button', { name: /^Done/ }).click()
const done = asking(page).getByRole('button', { name: 'Mark done' })
await done.click()
await done.click({ force: true, timeout: 300 }).catch(() => {})
await page.waitForTimeout(700)
db.slow = 0
check(db.marks === 1, `a double tap marks once (${db.marks} calls)`)
check(
  (await cards(page).count()) === 1 &&
    (await page.getByRole('button', { name: /^Waiting/ }).innerText()) === 'Waiting (1)',
  'it leaves Waiting, and the count goes down',
)
await page.getByRole('button', { name: /^Done \(\d+\)$/ }).click()
check(
  (await cards(page).first().innerText()).includes('Wake up call') &&
    /Done \d\d:\d\d/.test(await cards(page).first().innerText()),
  'Done lists it first, with when it was done',
)
await page.reload()
await page.getByRole('button', { name: /^Waiting/ }).waitFor()
check(
  (await page.getByRole('button', { name: /^Waiting/ }).innerText()) === 'Waiting (1)',
  'after a refresh it is still done',
)
db.refuse = true
await cards(page).first().getByRole('button', { name: /^Done/ }).click()
await asking(page).getByRole('button', { name: 'Mark done' }).click()
await asking(page).getByRole('alert').waitFor()
check(
  (await asking(page).getByRole('alert').innerText()).includes('This request is for another job'),
  'a refusal reads in plain words',
)
db.refuse = false
await asking(page).getByRole('button', { name: 'Cancel' }).click()
await page.setViewportSize({ width: 320, height: 700 })
check(
  await page.evaluate(() => document.documentElement.scrollWidth <= 320),
  'nothing slides sideways at 320',
)
await page.screenshot({ path: `${SHOTS}/rq-2-320.png`, fullPage: true })
await page.setViewportSize({ width: 1280, height: 900 })
await page.screenshot({ path: `${SHOTS}/rq-3-desktop.png`, fullPage: true })
await context.close()

// ===== 3. A new request, on any screen: a chime and a banner =================
db.requests = fresh()
;({ context, page } = await open('front_desk'))
await page.clock.install()
await page.goto(`${site.base}/in-house/`)
await page.getByText('Find a guest').first().waitFor()
await page.mouse.click(5, 300)
await page.clock.runFor(21_000)
await page.waitForTimeout(500)
check(
  (await page.evaluate(() => window.__tones)) === 0,
  'requests already waiting when the app opens make no sound',
)
db.requests.push({
  id: 'r-brand-new',
  kind: 'late_checkout',
  choice: '14:00',
  asked_at: new Date().toISOString(),
  done_at: null,
  room: room(4),
})
await page.clock.runFor(21_000)
const banner = page.locator('[role=status]', { hasText: 'waiting for your action' })
await banner.getByText(`Room ${rooms[4].number}`).waitFor()
const words = await banner.innerText()
check(
  words.includes(`Room ${rooms[4].number}`) && words.includes('Late checkout, until 2 pm'),
  `a new request shows a banner naming the room (${words.split('\n').join(' / ')})`,
)
check(words.includes('You have 3 requests'), 'it says how many are waiting')
check((await page.evaluate(() => window.__tones)) === 2, 'and chimes, two soft notes')
await page.waitForTimeout(600)
await page.screenshot({ path: `${SHOTS}/rq-4-alert-390.png` })
await banner.getByRole('link', { name: 'Open' }).click()
await page.getByRole('heading', { name: 'Requests', level: 1 }).waitFor()
check((await banner.count()) === 0, 'Open lands on Requests and the banner goes')
await context.close()

// ===== 4. Details: what the Concierge offers =================================
;({ context, page } = await open('admin', 1280))
await page.goto(`${site.base}/details/`)
const form = page.getByRole('form', { name: 'Concierge' })
await form.waitFor()
check(
  (await form.getByRole('checkbox').count()) === 12 &&
    (await form.getByRole('checkbox', { checked: true }).count()) === 12,
  'every item starts ticked',
)
await form.getByRole('checkbox', { name: /Laundry/ }).uncheck()
await form.getByRole('checkbox', { name: /A taxi/ }).uncheck()
await form.getByRole('button', { name: 'Save the Concierge' }).click()
await form.getByRole('status').waitFor()
check(
  JSON.stringify(db.saved) === '{"concierge_off":["laundry","taxi"]}',
  `Save sends exactly what was taken off (${JSON.stringify(db.saved)})`,
)
check((await form.innerText()).includes('10 of 12 on'), 'it says how many are on')
await form.screenshot({ path: `${SHOTS}/rq-5-details-ticks.png` })
await context.close()
;({ context, page } = await open('front_desk'))
await page.goto(`${site.base}/details/`)
await page.getByRole('form', { name: 'Concierge' }).waitFor()
check(
  (await page
    .getByRole('form', { name: 'Concierge' })
    .getByRole('checkbox', { disabled: true })
    .count()) === 12 &&
    (await page
      .getByRole('form', { name: 'Concierge' })
      .getByRole('button', { name: 'Save the Concierge' })
      .count()) === 0,
  'front desk sees the ticks read only, with no Save',
)
await context.close()

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('staff Requests')
