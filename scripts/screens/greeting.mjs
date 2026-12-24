// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/greeting.mjs: the greeting on Home, with the clock moved on.
 *
 * Checks: a new account hears Nice to meet you once, and the account is told
 * so; somebody who signed up before never hears it, on a new device too;
 * Good morning, afternoon or evening the first time each day; a short lock
 * keeps the words; 40 minutes, 4 hours and 5 days away each change them;
 * an hour's work on another screen is not away; signing out and in again
 * changes them; two people on one computer keep their own; and midnight is
 * not a new day for a night shift.
 *
 * Why: Anthony, 2026-12-24: "You don't greet them nice to meet you ... after
 * they have been away for some time, coming back, different greeting."
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/greeting.mjs [folder for screenshots]
 *
 * Never: wait for real time to pass; the page's clock is moved instead.
 */
import {
  check,
  chromium,
  finish,
  HOME_HEADING,
  json,
  serve,
  session,
  shotsFolder,
  SUPA,
  USER,
} from './lib.mjs'
import { newHotel } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const browser = await chromium.launch()
const MIN = 60_000
const HOUR = 60 * MIN

// A device: its own memory, its own clock (Lagos time, an hour ahead of UTC).
async function device(at, user) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const db = newHotel()
  db.name = 'Amarachi Test'
  const told = []
  await context.route(`${SUPA}/**`, (route) => {
    const request = route.request()
    if (request.url().includes('/auth/v1/user') && request.method() === 'PUT') {
      told.push(request.postDataJSON())
      return json(route, { ...user, user_metadata: { welcomed: true } })
    }
    return db.answer(route)
  })
  let now = Date.parse(at)
  const page = await context.newPage()
  await page.clock.install({ time: now })
  const signIn = (who) =>
    page.evaluate(
      ([s, t]) => {
        localStorage.setItem(
          'amara-guest-auth',
          JSON.stringify({ ...s, expires_at: t / 1000 + 9e6 }),
        )
        localStorage.setItem('amara-guest-last-use', String(t))
        sessionStorage.setItem('amara-guest-unlocked', '1')
      },
      [session(who), now],
    )
  await page.goto(`${site.base}/404.html`)
  await signIn(user)
  const look = async () => {
    await page.goto(`${site.base}/home/`)
    await page.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
    const title = await page.getByRole('heading', { level: 1 }).innerText()
    const line = await page.locator('main header p').nth(1).innerText()
    return { title, line, both: `${title} ${line}` }
  }
  // Away: the clock moves with nobody using the app, then the PIN is typed.
  const away = async (ms) => {
    await page.goto(`${site.base}/404.html`)
    now += ms
    await page.clock.setSystemTime(now)
    await signIn(user)
    return look()
  }
  return { page, told, look, away, signIn, context, move: (ms) => (now += ms), now: () => now }
}
const old = { ...USER, created_at: '2026-11-01T08:00:00Z', user_metadata: {} }

// ===== 1. A new account, once ================================================
{
  const made = { ...USER, created_at: '2026-12-24T08:50:00Z', user_metadata: {} }
  const d = await device('2026-12-24T09:00:00Z', made)
  const first = await d.look()
  check(first.title === 'Nice to meet you, Amarachi.', `a new account: ${first.both}`)
  await d.page.waitForTimeout(300)
  check(
    d.told.length === 1 && d.told[0].data?.welcomed === true,
    'the account is told, once, that it has been welcomed',
  )
  check((await d.look()).both === first.both, 'a refresh keeps the words')
  const back = await d.away(40 * MIN)
  check(!/meet/.test(back.title), `back after 40 minutes: ${back.both}`)
  await d.context.close()
  const phone = await device('2026-12-24T10:00:00Z', { ...made, user_metadata: { welcomed: true } })
  const other = await phone.look()
  check(other.title === 'Good morning, Amarachi.', `the same day on another device: ${other.both}`)
  check(phone.told.length === 0, 'and the account is not told again')
  await phone.context.close()
}

// ===== 2. Somebody who signed up before, on a new device =====================
const d = await device('2026-12-24T07:00:00Z', old)
const morning = await d.look()
check(morning.title === 'Good morning, Amarachi.', `first time that day: ${morning.both}`)
check(d.told.length === 0, 'an old account is not told anything')
await d.page.screenshot({ path: `${SHOTS}/g1-morning-390.png` })
check((await d.away(20 * MIN)).both === morning.both, 'a 20 minute lock keeps the words')

let last = morning
const step = async (ms, what, right) => {
  const now = await d.away(ms)
  check(now.title !== last.title && right(now), `${what}: ${now.both}`)
  last = now
}
const notGood = (g) => !/^(Good (morning|afternoon|evening)|Nice to meet)/.test(g.title)
await step(40 * MIN, 'back after 40 minutes', notGood)
await step(65 * MIN, 'back after an hour', notGood)
await step(4 * HOUR, 'back after 4 hours, in the afternoon', notGood)
await d.page.screenshot({ path: `${SHOTS}/g2-later-390.png` })
await step(16 * HOUR, 'the next morning, under 24 hours after the last Good morning', (g) =>
  g.title.startsWith('Good morning'),
)
await step(5 * 24 * HOUR, 'back after 5 days', (g) => /a few days/.test(g.line))

// Working on another screen for an hour is not away.
await d.page.goto(`${site.base}/rooms/`)
await d.page.getByRole('heading', { level: 1, name: 'Rooms' }).waitFor()
for (let i = 0; i < 6; i++) {
  d.move(10 * MIN)
  await d.page.clock.setSystemTime(d.now())
  await d.page.keyboard.press('Shift')
}
check((await d.look()).both === last.both, "an hour's work on Rooms keeps the words")

// Signing out and in again, a minute later.
await d.page.getByRole('button', { name: 'Menu', exact: true }).click()
await d.page.getByRole('menuitem', { name: 'Sign out' }).click()
await d.page.waitForURL('**/sign-in/')
await step(MIN, 'signed out and in again', notGood)

// Somebody else on the same computer: their own first greeting of the day.
await d.page.goto(`${site.base}/404.html`)
await d.signIn({ ...old, id: '00000000-0000-4000-8000-0000000000aa' })
check(
  (await d.look()).title.startsWith('Good '),
  'another person on the same computer gets their own greeting',
)
await d.context.close()

// ===== 3. A night shift ======================================================
{
  const n = await device('2026-12-24T20:00:00Z', old)
  const evening = await n.look()
  check(evening.title === 'Good evening, Amarachi.', `21:00: ${evening.both}`)
  const late = await n.away(4 * HOUR)
  check(notGood(late), `01:00, the same shift: ${late.both}`)
  await n.context.close()
}

await browser.close()
site.close()
finish('greeting')
