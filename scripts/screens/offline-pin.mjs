// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/offline-pin.mjs: unlocking with the PIN while the network is cut, at
 * the bar of a made up hotel, The Palm Court.
 *
 * Checks: a device where the PIN was never used online says it needs the
 * internet; once it was, a cold start with no network opens with the right PIN
 * and not with a wrong one; 5 wrong tries stop it, the right PIN included,
 * until the internet is back; a connection that only hangs, with an old sign
 * in, still gets to the PIN and in; a PIN the database refuses no longer opens
 * it offline; a day away signs out with no network; sign out leaves no mark, and holds on a
 * connection that hangs.
 *
 * Usage: build web/, then: node scripts/screens/offline-pin.mjs [folder for shots]
 */
import {
  check,
  chromium,
  finish,
  json,
  serve,
  session,
  shotsFolder,
  SUPA,
  token,
  USER,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve({ headers: true })
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const VENUE = {
  id: id(700),
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  currency: 'NGN',
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  dial_numbers: [],
  booking_payment: 'none',
}
const BEER = {
  id: id(10),
  section: 'Beer and soft',
  name: 'Heineken',
  unit: 'bottle',
  pack: 'bottle',
  pack_size: 1,
  case_word: null,
  case_size: null,
  start: 48,
  received: 0,
  sold: 38,
  wasted: 0,
  usual: 48,
  here: 10,
  gap: 0,
  counted_by: 'Tunde',
  counted_at: '2026-12-28T22:40:00Z',
}
const browser = await chromium.launch()

// ===== 1. A device: signed in, with the PIN still to be typed ================
// net: up, down (fails at once) or hangs (never answers).
async function device() {
  const d = { net: 'up', pin: '2580', asked: 0 }
  d.context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: 'allow',
  })
  await d.context.route(`${SUPA}/**`, async (route) => {
    if (d.net === 'down') return route.abort('internetdisconnected')
    if (d.net === 'hangs') return
    const path = new URL(route.request().url()).pathname
    if (path === '/auth/v1/user') return json(route, USER)
    if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
    if (path === '/rest/v1/rpc/check_my_pin') {
      d.asked++
      return json(route, JSON.parse(route.request().postData()).p_pin === d.pin ? 'ok' : 'wrong')
    }
    if (path === '/rest/v1/venue_members') return json(route, [{ role: 'bar', venue: VENUE }])
    if (path === '/rest/v1/rpc/inventory_list') return json(route, [BEER])
    return json(route, [])
  })
  // A new tab, as the app closed and opened again.
  d.fresh = async () => {
    await d.page?.close()
    d.page = await d.context.newPage()
    d.page.on('pageerror', (e) => check(false, e.message))
    await d.page.goto(`${site.base}/inventory/`)
  }
  d.type = async (pin) => {
    const box = d.page.getByLabel('Your PIN')
    await box.waitFor({ timeout: 20_000 })
    await d.page.waitForFunction(() => !document.querySelector('input:disabled'))
    await box.fill(pin)
  }
  d.says = (words) => d.page.getByText(words).waitFor({ timeout: 20_000 })
  d.opens = () =>
    d.page.getByRole('heading', { name: 'In the bar (1)' }).waitFor({ timeout: 20_000 })
  d.marks = () =>
    d.page.evaluate(async () => {
      const db = await new Promise((done) => {
        const ask = indexedDB.open('amara-guest-copies', 1)
        ask.onsuccess = () => done(ask.result)
      })
      return new Promise((done) => {
        const ask = db.transaction('kept').objectStore('kept').getAllKeys()
        ask.onsuccess = () => done(ask.result.filter((k) => k.endsWith(' pin')).length)
      })
    })
  d.marked = async (many) => {
    for (let i = 0; i < 100 && (await d.marks()) !== many; i++) await d.page.waitForTimeout(100)
    return (await d.marks()) === many
  }
  d.page = await d.context.newPage()
  await d.page.goto(`${site.base}/sign-in/`)
  await d.page.evaluate(
    ([s]) => {
      localStorage.setItem('amara-guest-auth', JSON.stringify(s))
      localStorage.setItem('amara-guest-last-use', String(Date.now()))
    },
    // The email code was used 30 hours ago, as on any working day.
    [{ ...session(), access_token: token(USER, Math.floor(Date.now() / 1000) - 30 * 3600) }],
  )
  await d.fresh()
  // The app itself is on the device.
  await d.page.evaluate(() => navigator.serviceWorker.ready).catch(() => {})
  return d
}
async function usedHere() {
  const d = await device()
  await d.type('2580')
  await d.opens()
  check(await d.marked(1), 'unlocked online once, the device can check the PIN')
  await d.page.evaluate(() => navigator.serviceWorker.ready)
  return d
}

// ===== 2. The days it has to get right =======================================
async function neverUsed() {
  const d = await device()
  d.net = 'down'
  await d.type('2580')
  await d.says('No connection. Check the internet, then try again.')
  check(true, 'a PIN never used here online needs the internet')
}
async function coldStart() {
  const d = await usedHere()
  const before = d.asked
  d.net = 'down'
  await d.fresh()
  await d.type('1111')
  await d.says('That PIN is not right. Please try again.')
  check(true, 'no network: a wrong PIN is refused')
  await d.type('2580')
  await d.opens()
  check(d.asked === before, 'no network: the right PIN opens the app and its stock')
  await d.page.screenshot({ path: `${SHOTS}/pin1-open-390.png` })
  await d.fresh()
  for (let i = 0; i < 4; i++) {
    await d.type('1111')
    await d.says('That PIN is not right. Please try again.')
  }
  await d.type('1111')
  await d.says('5 wrong tries. Connect to the internet, then type your PIN again.')
  await d.page.screenshot({ path: `${SHOTS}/pin2-tries-390.png` })
  await d.fresh()
  await d.type('2580')
  await d.says('5 wrong tries. Connect to the internet, then type your PIN again.')
  check(true, '5 wrong tries stop it, a new tab and the right PIN included')
  d.net = 'up'
  await d.type('2580')
  await d.opens()
  check(d.asked === before + 1, 'with the internet back, the database opens it')
}
async function hangs() {
  const d = await usedHere()
  await d.page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('amara-guest-auth'))
    s.expires_at = Math.floor(Date.now() / 1000) - 60
    localStorage.setItem('amara-guest-auth', JSON.stringify(s))
  })
  d.net = 'hangs'
  const start = Date.now()
  await d.fresh()
  await d.type('2580')
  await d.opens()
  const took = Math.round((Date.now() - start) / 1000)
  check(took < 25, `a connection that only hangs, with an old sign in: in after ${took} seconds`)
}
async function changedElsewhere() {
  const d = await usedHere()
  d.pin = '4826'
  await d.fresh()
  await d.type('2580')
  await d.says('That PIN is not right. Please try again.')
  check(await d.marked(0), 'a PIN the database refuses is forgotten here')
  d.net = 'down'
  await d.type('2580')
  await d.says('No connection. Check the internet, then try again.')
  check(true, 'and no longer opens it with no network')
}
async function dayAway() {
  const d = await usedHere()
  d.net = 'down'
  await d.page.evaluate(() =>
    localStorage.setItem('amara-guest-last-use', String(Date.now() - 25 * 3600 * 1000)),
  )
  await d.page.evaluate(() => sessionStorage.clear())
  await d.page.goto(`${site.base}/inventory/`)
  await d.says('You were signed out after a day away. Sign in again with your email.')
  check(await d.marked(0), 'a day away signs out with no network, and leaves no mark')
  check(await d.page.evaluate(() => !localStorage.getItem('amara-guest-auth')), 'and no sign in')
}
async function signOut() {
  const d = await usedHere()
  await d.fresh()
  await d.page.getByRole('button', { name: 'Not you? Sign out' }).click()
  await d.page.getByLabel('Email').waitFor()
  check(await d.marked(0), 'signing out leaves no mark')
}
async function signOutHangs() {
  const d = await usedHere()
  await d.fresh()
  await d.page.getByLabel('Your PIN').waitFor()
  d.net = 'hangs'
  await d.page.getByRole('button', { name: 'Not you? Sign out' }).click()
  await d.page.getByLabel('Your work email').waitFor({ timeout: 20_000 })
  await d.page.reload()
  await d.page.getByLabel('Your work email').waitFor({ timeout: 20_000 })
  check(await d.marked(0), 'signing out on a connection that hangs stays signed out')
}

await Promise.all([neverUsed(), coldStart(), hangs()])
await Promise.all([changedElsewhere(), dayAway(), signOut(), signOutHangs()])
site.close()
await browser.close()
finish('offline PIN')
