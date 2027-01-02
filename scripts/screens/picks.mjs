// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/picks.mjs: quick buttons and drop downs, on every staff screen.
 *
 * Why: Anthony, 2026-12-28, for the third time: more than 3 quick buttons are
 * a drop down on a phone and one line on a tablet or a computer, "and the
 * same thing goes to other places where you have multiple quick buttons". A
 * rule he has to repeat belongs in a check.
 *
 * Checks, at 320, 390, 768 and 1280: a row of choices never has more than 3
 * on a phone, never takes a second line and never runs past its edge; a drop
 * down has its triangle; and Private Opinions and History are a drop down on
 * a phone and buttons from a tablet up, still set after the screen turns.
 *
 * Needs: a build made with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/picks.mjs
 *
 * Never: leave a row out to get green.
 */
import {
  check,
  choose,
  chosen,
  chromium,
  finish,
  fromMenu,
  serve,
  signedIn,
  SUPA,
  wrongRows,
} from './lib.mjs'
import { newHotel, newRestaurant } from './hotel.mjs'
import { SCREENS } from './list.mjs'

const site = serve()
const browser = await chromium.launch()

// ===== 1. Every screen, at every width =======================================
const EXTRA = [
  { path: '/check-ins/', ready: 'rooms in use', then: ['tab', /^Bookings/], as: 'bookings' },
  {
    path: '/check-ins/',
    ready: 'rooms in use',
    then: ['tab', /^Bookings/, 'button', /^New booking/],
    as: 'new booking',
  },
  {
    path: '/in-house/',
    ready: 'Find a guest',
    press: '103',
    then: ['button', /^Take a payment/],
    as: 'payment',
  },
  { path: '/home/', ready: 'Set up your venue', none: true, as: 'set up' },
]
const ALL = [...SCREENS, ...EXTRA]
const jobs = [320, 390, 768, 1280].flatMap((w) => ALL.map((s) => [s, w]))
let looked = 0
async function look([s, width]) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: 'reduce',
  })
  await signedIn(context, site.base)
  const db = s.restaurant ? newRestaurant() : newHotel()
  await context.route(`${SUPA}/**`, (route) =>
    s.none && /\/(venues|venue_members)\b/.test(route.request().url())
      ? route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
      : db.answer(route),
  )
  const page = await context.newPage()
  const name = `${s.path}${s.as ? ` ${s.as}` : ''} at ${width}`
  try {
    await page.goto(site.base + s.path)
    await page.getByText(s.ready).first().waitFor({ timeout: 15000 })
    if (s.press)
      await page
        .getByRole('button', { name: new RegExp(`^${s.press}\\b`) })
        .first()
        .click()
    for (let i = 0; i < (s.then ?? []).length; i += 2)
      await page
        .getByRole(s.then[i], { name: s.then[i + 1] })
        .first()
        .click()
    await page.waitForTimeout(350)
    const wrong = await wrongRows(page)
    looked += 1
    if (wrong.length) check(false, `${name}: ${wrong.join(' | ')}`)
  } catch (e) {
    check(false, `${name} did not open: ${e.message.split('\n')[0]}`)
  }
  await context.close()
}
await Promise.all(
  [0, 1, 2, 3].map(async () => {
    while (jobs.length) await look(jobs.shift())
  }),
)
check(looked === ALL.length * 4, `${looked} screens looked at, at 320, 390, 768 and 1280`)

// ===== 2. The two he named ===================================================
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, newHotel().answer)
const page = await context.newPage()
await page.goto(`${site.base}/home/`)
for (const [item, group, count] of [
  ['Private Opinions', 'Unhappy', 4],
  ['History', 'This month', 6],
]) {
  await page.setViewportSize({ width: 390, height: 844 })
  await fromMenu(page, item)
  const show = page.locator('main').getByLabel('Show', { exact: true })
  await show.waitFor()
  const tag = () => show.evaluate((e) => e.tagName)
  check((await tag()) === 'SELECT', `${item}: one drop down on a phone`)
  await choose(page.locator('main'), group)
  check((await chosen(page.locator('main'), 'Show')) === group, `${item}: ${group} can be picked`)
  for (const [width, words] of [
    [768, 'a tablet'],
    [1280, 'a computer'],
  ]) {
    await page.setViewportSize({ width, height: 900 })
    await page.waitForTimeout(300)
    check(
      (await tag()) !== 'SELECT' && (await show.getByRole('button').count()) === count,
      `${item}: ${count} buttons on one line on ${words}`,
    )
    check(
      (await chosen(page.locator('main'), 'Show')) === group,
      `${item}: ${group} is still picked on ${words}`,
    )
  }
}

// ===== 3. Beside another thing, a drop down goes back to buttons ==============
// "A run of rooms" and "One room" stand beside the small i. Once the line was
// too short for a moment, they stayed a drop down for good (2027-01-02).
await page.setViewportSize({ width: 390, height: 844 })
await page.goto(`${site.base}/rooms/`)
const how = page.getByLabel('How many rooms')
await how.waitFor()
await page.setViewportSize({ width: 240, height: 844 })
await page.waitForTimeout(400)
check((await how.evaluate((e) => e.tagName)) === 'SELECT', 'two choices, no room: a drop down')
await page.setViewportSize({ width: 390, height: 844 })
await page.waitForTimeout(400)
check((await how.getByRole('radio').count()) === 2, 'room again: two buttons on one line')

await browser.close()
site.close()
finish('picks')
