// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/offline.mjs: the bar of a made up hotel, The Palm Court, with the
 * network really cut: the site's own server and the database both.
 *
 * Checks: a refresh with no network opens the app and its lists; another screen
 * opens; the top bar says how old the list is; a count and a list for the store
 * wait on the device, through a refresh, and go in by themselves, once each,
 * with how long they waited; an answer lost on the way is not a second count;
 * a refused count opens again as it was typed; signing out says what is left,
 * with no network too, wipes the copies and keeps the saves; another person sees neither; the
 * device holds no guest's name in plain words; a cold start asks for the PIN.
 *
 * Usage: build web/, then: node scripts/screens/offline.mjs [folder for shots]
 */
import {
  check,
  chromium,
  finish,
  fromMenu,
  json,
  savedOnce,
  serve,
  shotsFolder,
  signedIn,
  SUPA,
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
const GUEST = 'Adaeze Testperson'

// ===== 1. The database: it does a key once, and can be cut off ===============
let n = 10
const drink = (name, here, usual) => ({
  id: id(n++),
  section: 'Beer and soft',
  name,
  unit: 'bottle',
  pack: 'bottle',
  pack_size: 1,
  case_word: null,
  case_size: null,
  start: usual,
  received: 0,
  sold: usual - here,
  wasted: 0,
  usual,
  here,
  gap: 0,
  counted_by: 'Tunde',
  counted_at: '2026-12-28T22:40:00Z',
})
function newBar(role = 'bar') {
  const bar = { items: [drink('Heineken', 10, 48), drink('Table water', 65, 96)] }
  // up, down, or lost: it does the save and the answer never arrives.
  bar.net = 'up'
  bar.keys = new Map()
  bar.tries = 0
  bar.answer = async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    const save = path === '/rest/v1/rpc/save_once'
    if (bar.net === 'down' || (bar.net === 'lost' && !save))
      return route.abort('internetdisconnected')
    if (path === '/auth/v1/user') return json(route, USER)
    if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
    if (path === '/rest/v1/venue_members') return json(route, [{ role, venue: VENUE }])
    if (path === '/rest/v1/rpc/inventory_list') return json(route, bar.items)
    if (path === '/rest/v1/guests')
      return json(route, [{ id: id(900), name: GUEST, phone: '+2340000000000', visit_count: 3 }])
    if (!save) return json(route, [])
    bar.tries++
    const body = savedOnce(req)
    let answer = [200, false]
    if (!bar.keys.has(body.p_key)) {
      const moved = (l) => bar.items.find((i) => i.id === l.item_id).here !== l.seen
      if (body.p_action === 'count' && body.p_lines.some(moved))
        answer = [500, { code: '40001', message: 'moved' }]
      else {
        bar.keys.set(body.p_key, body)
        if (body.p_action === 'count')
          for (const l of body.p_lines) bar.items.find((i) => i.id === l.item_id).here = l.counted
        answer = [200, true]
      }
    }
    if (bar.net === 'lost') return route.abort('internetdisconnected')
    return json(route, answer[1], answer[0])
  }
  bar.set = (net) => {
    bar.net = net
    site.cut(net === 'down')
  }
  return bar
}
const browser = await chromium.launch()
async function open(bar) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: 'allow',
  })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, bar.answer)
  const page = await context.newPage()
  page.on('pageerror', (e) => check(false, e.message))
  await page.goto(`${site.base}/inventory/`)
  await page.getByRole('heading', { name: /In the bar/ }).waitFor()
  // The app is on the device once its background script is running this page.
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.waitForFunction(() => navigator.serviceWorker.controller)
  return { context, page }
}
const waits = (page, words) => page.getByRole('button', { name: words })
const online = (page) => page.evaluate(() => window.dispatchEvent(new Event('online')))
const until = async (ok, ms = 15_000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100)))
    if (await ok()) return true
  return false
}
async function countBar(page, heineken, water) {
  await page.getByRole('button', { name: 'Count', exact: true }).click()
  const count = page.getByRole('region', { name: 'Count' })
  await count.getByLabel('Heineken, bottles').fill(String(heineken))
  await count.getByLabel('Table water, bottles').fill(String(water))
  await count.getByRole('button', { name: 'Check' }).click()
  await page.getByRole('button', { name: 'Save the count' }).click()
}

// ===== 2. Cut, refreshed, counted, refreshed, and back =======================
async function cutAndBack() {
  const bar = newBar()
  const { page } = await open(bar)
  bar.set('down')
  await page.reload()
  await page.getByRole('heading', { name: 'In the bar (2)' }).waitFor({ timeout: 20_000 })
  check(true, 'a refresh with no network opens the app and its stock')
  check(
    await until(() => page.getByText(/^Weak internet, updated \d\d:\d\d$/).isVisible()),
    'the top bar says how old it is',
  )
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 })
    const fits = await page
      .getByText(/^Weak internet, updated/)
      .evaluate((line) => line.scrollWidth <= line.clientWidth)
    check(fits, `its time is not cut off at ${width}`)
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await countBar(page, 8, 65)
  await page
    .getByText('Count saved on this device. It goes in by itself when the internet is back.')
    .waitFor()
  check(true, 'the count is saved on the device, and says so')
  check(
    await until(async () =>
      /Heineken\s*Sold 0\s*(Low\s*)?8\s*of 48/.test(await page.locator('main').innerText()),
    ),
    'the screen shows what was counted',
  )
  await waits(page, '1 save is waiting for the internet').waitFor()
  await page.reload()
  await waits(page, '1 save is waiting for the internet').waitFor({ timeout: 20_000 })
  check(/8\s*of 48/.test(await page.locator('main').innerText()), 'a refresh keeps it')
  await page.getByRole('button', { name: 'Restock' }).click()
  await page.getByRole('button', { name: /^Send/ }).click()
  await page.getByText(/The store will not see it until the internet is back/).waitFor()
  await waits(page, '2 saves are waiting for the internet').click()
  const list = page.getByRole('alertdialog')
  check(
    /Count of the bar, 2 drinks\s*Saved today at[\s\S]*List for the store, 2 drinks/.test(
      await list.innerText(),
    ),
    'it lists what waits, oldest first',
  )
  await page.screenshot({ path: `${SHOTS}/offline1-waiting-390.png` })
  await list.getByRole('button', { name: 'Close' }).click()
  await page.screenshot({ path: `${SHOTS}/offline2-home-390.png` })
  await page.getByRole('link', { name: 'Requests' }).first().click()
  await page.waitForURL('**/requests/**')
  check(
    await until(() => page.getByRole('heading', { name: 'Requests' }).first().isVisible()),
    'another screen opens with no network',
  )
  await new Promise((r) => setTimeout(r, 1500))
  bar.set('up')
  await online(page)
  check(await until(() => bar.keys.size === 2), 'back on the network, both go in by themselves')
  const [count, ask] = [...bar.keys.values()]
  check(
    count.p_action === 'count' && ask.p_action === 'ask' && count.p_waited >= 2,
    `in order, with how long they waited (${count.p_waited} seconds)`,
  )
  check(
    await until(async () => !(await page.getByText(/waiting for the internet/).count())),
    'the line goes',
  )
}

// ===== 3. The answer is lost on the way ======================================
async function lostAnswer() {
  const bar = newBar()
  const { page } = await open(bar)
  bar.net = 'lost'
  await countBar(page, 9, 65)
  await page.getByText(/Count saved on this device/).waitFor()
  bar.net = 'up'
  await online(page)
  check(await until(() => bar.tries >= 2), 'with the answer lost, it is sent again')
  check(
    await until(async () => !(await page.getByText(/waiting for the internet/).count())),
    'and is known to be in',
  )
  const keys = [...bar.keys.values()]
  check(keys.length === 1 && bar.items[0].here === 9, 'it counts once')
  await page.reload()
  await page.getByRole('heading', { name: 'In the bar (2)' }).waitFor()
  await page.waitForTimeout(1500)
  check(bar.keys.size === 1, 'and is never sent again')
}

// ===== 4. Sold by somebody else meanwhile: refused, and typed again ==========
async function refused() {
  const bar = newBar()
  const { page } = await open(bar)
  bar.net = 'down'
  await countBar(page, 8, 60)
  await page.getByText(/Count saved on this device/).waitFor()
  bar.items[0].here = 7
  bar.net = 'up'
  await online(page)
  await waits(page, '1 count was not saved').click()
  const list = page.getByRole('alertdialog')
  check(
    /sold or came in while you were counting, so this count was not used/.test(
      await list.innerText(),
    ),
    'a refused count says why',
  )
  await page.screenshot({ path: `${SHOTS}/offline3-refused-390.png` })
  await list.getByRole('button', { name: 'Count again' }).click()
  await page.getByText('Count not finished: 2 of 2, saved as a draft.').waitFor()
  await page
    .getByText(/7\s*of 48|^7$/)
    .first()
    .waitFor()
  await page.getByRole('button', { name: 'Count', exact: true }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  const count = page.getByRole('region', { name: 'Count' })
  check(
    (await count.getByText('It was 8 bottles. Count this again').count()) === 1 &&
      (await count.getByLabel('Table water, bottles').inputValue()) === '60',
    'only the drink that moved is asked for again',
  )
  check(bar.keys.size === 0, 'nothing of it went in')
}

// ===== 5. What is left on the device =========================================
async function whatIsLeft() {
  const bar = newBar('front_desk')
  const { context, page } = await openDesk(bar)
  const plain = await onDevice(page)
  check(plain.copies > 3, `the lists are on the device (${plain.copies})`)
  check(!plain.words.includes(GUEST), "no guest's name is on it in plain words")
  // A save of theirs that waits.
  await page.evaluate(
    ([user, venue]) =>
      localStorage.setItem(
        `amara-guest-waiting:${user}:k1`,
        JSON.stringify({
          id: '00000000-0000-4000-8000-000000000001',
          at: Date.now(),
          venueId: venue,
          action: 'ask',
          args: { place: 'bar', lines: [] },
          label: 'List for the store, 1 drink',
        }),
      ),
    [USER.id, VENUE.id],
  )
  bar.net = 'down'
  // The made up sign in is put back on every page, so take it off here: a
  // sign out must last.
  await context.addInitScript(() => {
    if (localStorage.getItem('left')) localStorage.removeItem('amara-guest-auth')
  })
  await page.evaluate(() => localStorage.setItem('left', '1'))
  await fromMenu(page, 'Sign out')
  const ask = page.getByRole('alertdialog')
  check(
    /1 save is still waiting on this device\. Nobody else will see it/.test(await ask.innerText()),
    'signing out says what has not gone in',
  )
  await page.screenshot({ path: `${SHOTS}/offline4-signout-390.png` })
  await ask.getByRole('button', { name: 'Sign out' }).click()
  await page.getByLabel(/email/i).waitFor()
  const after = await onDevice(page)
  check(after.copies === 0, 'signed out, no list is left on the device')
  check(after.words.includes('List for the store'), 'the save is')
  // Somebody else signs in on this device: it is not theirs to see or send.
  bar.net = 'up'
  await page.evaluate(() => {
    localStorage.removeItem('left')
    const other = '00000000-0000-0000-0000-0000000000b2'
    const names = Object.keys(localStorage).filter((k) => k.startsWith('amara-guest-waiting:'))
    for (const k of names) {
      localStorage.setItem(k.replace(/waiting:[^:]+/, `waiting:${other}`), localStorage.getItem(k))
      localStorage.removeItem(k)
    }
  })
  await page.goto(`${site.base}/home/`)
  await page.getByRole('button', { name: 'Menu', exact: true }).waitFor()
  await page.waitForTimeout(2500)
  check(
    bar.tries === 0 && !(await page.getByText(/waiting for the internet/).count()),
    "another person's save is neither shown nor sent",
  )
  // The app closed and opened with no network: the PIN is asked for, as decided.
  bar.net = 'down'
  const cold = await context.newPage()
  await cold.addInitScript(() => sessionStorage.removeItem('amara-guest-unlocked'))
  await cold.goto(`${site.base}/home/`)
  await cold.waitForURL('**/sign-in/**', { timeout: 20_000 })
  check(
    await until(async () => /PIN/.test(await cold.locator('body').innerText())),
    'opened new with no network, it asks for the PIN and shows no list',
  )
}
async function openDesk(bar) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    serviceWorkers: 'allow',
  })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, bar.answer)
  const page = await context.newPage()
  page.on('pageerror', (e) => check(false, e.message))
  await page.goto(`${site.base}/gold-list/`)
  await page.getByText(GUEST).first().waitFor()
  await page.waitForTimeout(1500)
  return { context, page }
}
// Every word in the browser's stores, and how many scrambled lists there are.
const onDevice = (page) =>
  page.evaluate(async () => {
    const db = await new Promise((done) => {
      const ask = indexedDB.open('amara-guest-copies', 1)
      ask.onsuccess = () => done(ask.result)
    })
    const all = (how) =>
      new Promise((done) => {
        const ask = db.transaction('kept').objectStore('kept')[how]()
        ask.onsuccess = () => done(ask.result)
      })
    const read = (b) => new TextDecoder().decode(b)
    const inside = (await all('getAll')).map((v) => (v.sealed ? read(v.sealed) : String(v)))
    const names = await all('getAllKeys')
    return {
      copies: names.filter((k) => !k.endsWith(' key')).length,
      words: [
        ...inside,
        ...names,
        JSON.stringify(localStorage),
        JSON.stringify(sessionStorage),
      ].join(),
    }
  })

// The first alone, because it cuts the site's own server.
await cutAndBack()
await Promise.all([lostAnswer(), refused(), whatIsLeft()])
site.close()
await browser.close()
finish('offline')
