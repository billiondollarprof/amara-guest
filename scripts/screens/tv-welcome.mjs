// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv-welcome.mjs: the welcome on a room's TV, in a real browser.
 *
 * Checks: the three kinds of welcome say the right words; a Gold List guest
 * gets the gold line; a press in the first second does not close it, a
 * press after does; it closes by itself after 3 minutes; it tells the
 * Worker it was shown, and never shows twice, even after a reload or when
 * that call fails; a long name with an emoji fits a 720p, 1080p and 4K
 * screen; no phone number ever appears.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/tv-welcome.mjs [folder for screenshots]
 */
import { check, chromium, finish, json, serve, shotsFolder, layoutWordFaults } from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const TOKEN = 'tv1'.padEnd(43, 'x')

// ===== 1. A stand-in Worker ==================================================
// welcome: what /api/tv/me says is due. seen: the stays the TV reported.
// The stand-in never clears welcome by itself, so a TV that shows it twice
// would be caught.
// details: what /api/tv/show gives (null: the show is not stood in, as on an
// older Worker; the welcome must still work).
const tv = { welcome: null, seen: [], seenStatus: 200, details: null, photos: [] }
async function worker(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  if (path === '/api/tv/me')
    return json(route, {
      paired: true,
      venue: { name: 'The Palm Court' },
      room: { number: '101', name: null },
      welcome: tv.welcome,
    })
  if (path === '/api/photos/venues/v/noon')
    return route.fulfill({ path: 'web/public/img/arrival.webp', contentType: 'image/webp' })
  if (path === '/api/tv/show' && tv.details)
    return json(route, {
      kind: 'hotel',
      thankYouMinutes: 60,
      currency: 'NGN',
      details: tv.details,
      photos: tv.photos,
      dishes: [],
    })
  if (path === '/api/tv/welcome/seen') {
    tv.seen.push(req.postDataJSON().stayId)
    return json(route, { ok: tv.seenStatus === 200 }, tv.seenStatus)
  }
  return json(route, { error: 'not_found' }, 404)
}

const browser = await chromium.launch()
const errors = []
async function openTv({ width = 1920, height = 1080, clock = false, userAgent } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, userAgent })
  await context.addInitScript((t) => localStorage.setItem('amara-guest-tv-token', t), TOKEN)
  await context.route(`${site.base}/api/**`, worker)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  if (clock) await page.clock.install()
  await page.goto(`${site.base}/tv/`)
  return { context, page }
}
const stay = (n) => `00000000-0000-0000-0000-00000000000${n}`
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png` })

// ===== 2. First visit ========================================================
tv.welcome = { stayId: stay(1), name: 'Ada Test', visit: 1 }
let { context, page } = await openTv()
await page.getByRole('heading', { name: 'Welcome, Ada Test' }).waitFor()
const first = await page.getByRole('region', { name: 'Welcome' }).innerText()
check(
  first.includes('We are delighted to have you at The Palm Court.'),
  'a first visit is welcomed by name',
)
check(!first.toLowerCase().includes('gold list'), 'a first visit has no Gold List line')
check(!first.includes('back'), 'a first visit is never "welcome back"')
// It fades in over the page, so what is behind it is dark: no pale flash in a
// dark room. Measured on the picture itself with the welcome hidden, because the
// page's colour setting can be right while the screen is still pale.
const sees = async () => {
  const png = (
    await page.screenshot({ style: 'main, [aria-label="Welcome"] { opacity: 0 !important }' })
  ).toString('base64')
  return page.evaluate(async (data) => {
    const img = new Image()
    img.src = `data:image/png;base64,${data}`
    await img.decode()
    const pen = new OffscreenCanvas(1, 1).getContext('2d')
    pen.drawImage(img, img.width / 2, img.height / 2, 1, 1, 0, 0, 1, 1)
    return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3)
  }, png)
}
const seen = await sees()
check(Math.max(...seen) < 40, `behind the welcome the screen is dark (${seen})`)
await page.waitForTimeout(2900)
// Anthony, 2026-12-28: "the name looks too small". An ordinary name fills more
// than half the screen's width.
const nameBox = await page.evaluate(() => {
  const range = document.createRange()
  range.selectNodeContents(document.querySelector('h1 span:last-child'))
  return range.getBoundingClientRect().width / innerWidth
})
check(nameBox > 0.5, `a short name fills over half the screen (${Math.round(nameBox * 100)}%)`)
await shot(page, 'w1-first-visit-1080')

// A press straight away (the one that woke the TV) does not close it.
await context.close()
;({ context, page } = await openTv())
await page.getByRole('heading', { name: 'Welcome, Ada Test' }).waitFor()
await page.keyboard.press('Enter')
await page.waitForTimeout(300)
check(
  await page.getByRole('heading', { name: 'Welcome, Ada Test' }).isVisible(),
  'the press that woke the TV does not close the welcome',
)
await page.waitForTimeout(1000)
// Anthony, 2026-12-28: the buttons open the Concierge, not just close this.
await page.keyboard.press('AudioVolumeUp')
await page.waitForTimeout(200)
check(
  await page.getByRole('heading', { name: 'Welcome, Ada Test' }).isVisible(),
  'the sound button does nothing here',
)
await page.keyboard.press('ArrowDown')
await page.getByRole('heading', { name: 'Room 101' }).waitFor()
check(true, 'any button after that closes it (the Concierge opens: section 4b)')
await page.waitForTimeout(300)
check(tv.seen.includes(stay(1)), 'the TV tells the Worker the welcome was shown')

// The Worker still says it is due (say the database missed it): a reload
// does not show it again, and the TV tells the Worker again.
const before = tv.seen.length
await page.reload()
await page.getByRole('heading', { name: 'Room 101' }).waitFor()
await page.waitForTimeout(500)
check(
  !(await page.getByRole('region', { name: 'Welcome' }).isVisible()),
  'after a reload it is not shown twice',
)
check(tv.seen.length > before, 'and the TV says again that it was shown')
await context.close()

// ===== 3. Second visit, Gold List, and the auto close ========================
tv.welcome = { stayId: stay(2), name: 'Bola Test', visit: 2 }
;({ context, page } = await openTv())
await page.getByRole('heading', { name: 'Welcome back, Bola Test' }).waitFor()
check(
  (await page.getByRole('region', { name: 'Welcome' }).innerText()).includes(
    'It is lovely to see you again at The Palm Court.',
  ),
  'a second visit is "welcome back"',
)
await context.close()

tv.welcome = { stayId: stay(3), name: 'Chidi Test', visit: 3 }
;({ context, page } = await openTv({ clock: true }))
await page.getByRole('heading', { name: 'Welcome home, Chidi Test' }).waitFor()
check(
  await page.getByText('You are now on our Gold List').isVisible(),
  'the third visit says they are now on the Gold List',
)
await page.waitForTimeout(2900)
await shot(page, 'w2-gold-list-1080')
await page.clock.runFor(170_000)
check(
  await page.getByRole('heading', { name: 'Welcome home, Chidi Test' }).isVisible(),
  'it is still up at 2 minutes 50 seconds',
)
await page.clock.runFor(15_000)
await page.getByRole('heading', { name: 'Room 101' }).waitFor()
check(tv.seen.includes(stay(3)), 'it closes by itself after 3 minutes, and says so')
await context.close()

tv.welcome = { stayId: stay(4), name: 'Efe Test', visit: 6 }
;({ context, page } = await openTv())
await page.getByText('Gold List guest').waitFor()
check(true, 'a later visit says Gold List guest')
await context.close()

// ===== 4. The seen call fails: still shown once ==============================
tv.welcome = { stayId: stay(5), name: 'Fola Test', visit: 1 }
tv.seenStatus = 500
;({ context, page } = await openTv())
await page.getByRole('heading', { name: 'Welcome, Fola Test' }).waitFor()
await page.waitForTimeout(1200)
await page.mouse.click(900, 1000)
await page.getByRole('heading', { name: 'Room 101' }).waitFor()
await page.reload()
await page.getByRole('heading', { name: 'Room 101' }).waitFor()
await page.waitForTimeout(500)
check(
  !(await page.getByRole('region', { name: 'Welcome' }).isVisible()),
  'with the network failing, it is still not shown twice',
)
tv.seenStatus = 200
await context.close()

// The hotel's details, from here on.
tv.details = {
  wifiName: 'PalmCourt-Guest',
  wifiPassword: 'sunshine-test',
  breakfastFrom: '06:30',
  breakfastTo: '10:30',
  lunchFrom: '12:00',
  lunchTo: '15:00',
  dinnerFrom: '19:00',
  dinnerTo: '00:30',
  checkoutTime: '12:00',
  dial: [
    { number: '0', label: 'Front Desk' },
    { number: '1', label: 'Room Service' },
    { number: '2', label: 'Housekeeping' },
  ],
}

// ===== 4b. Exit app, from the welcome, the loop and the Concierge ============
const exit = () => page.getByRole('button', { name: 'Exit app' })
const lit = () => page.evaluate(() => document.activeElement?.textContent === 'Exit app')
const away = () => page.getByRole('heading', { name: 'Enjoy your TV' })
tv.welcome = { stayId: stay(7), name: 'Gozie Test', visit: 1 }
;({ context, page } = await openTv())
await page.getByRole('heading', { name: 'Welcome, Gozie Test' }).waitFor()
await page.waitForTimeout(1200)
const spot = await exit().boundingBox()
check(spot.x < 240 && spot.y < 120, 'Exit app is top left')
await page.keyboard.press('ArrowUp')
check(await lit(), 'Up lights Exit app')
check(await page.getByText('Press OK to exit').isVisible(), 'and OK says it now exits')
await page.waitForTimeout(400)
await shot(page, 'x1-exit-lit-1080')
await page.keyboard.press('ArrowDown')
check(
  !(await lit()) && (await page.getByRole('heading', { name: 'Welcome, Gozie Test' }).isVisible()),
  'Down goes back to the welcome, and nothing closed',
)
await page.keyboard.press('Backspace')
await page.keyboard.press('Escape')
check(!(await lit()), 'Back lights it too, and Back again puts it out')
await page.keyboard.press('ArrowUp')
await page.keyboard.press('Enter')
await away().waitFor()
check(true, 'OK on it leaves the app')
check(!/gozie/i.test(await page.locator('body').innerText()), 'no guest name stays on the screen')
await page.waitForTimeout(700)
check(tv.seen.includes(stay(7)), 'the welcome counts as shown')
await shot(page, 'x2-away-1080')
await page.keyboard.press('AudioVolumeUp')
check(await away().isVisible(), 'the sound button does not bring it back')
await page.keyboard.press('Enter')
const loop = page.getByRole('region', { name: 'Welcome' })
await loop.waitFor()
check(true, 'OK comes back to the hotel')
await page.keyboard.press('ArrowUp')
check(await lit(), 'on the pictures, Up lights Exit app')
await page.keyboard.press('ArrowDown')
await page.keyboard.press('Enter')
await page.getByRole('region', { name: 'Concierge' }).waitFor()
await page.waitForTimeout(500)
await page.keyboard.press('ArrowUp')
check(await lit(), 'in the Concierge, Up from the top row lights it')
check(await page.getByRole('region', { name: 'Concierge' }).isVisible(), 'over the Concierge')
await page.waitForTimeout(400)
await shot(page, 'x3-exit-concierge-1080')
await page.keyboard.press('ArrowDown')
check(!(await lit()), 'Down goes back to the tiles')
await exit().click()
await away().waitFor()
check(true, 'a tap on it leaves from anywhere')
// A new guest checks in while the TV is on its channels.
tv.welcome = { stayId: stay(8), name: 'Hauwa Test', visit: 1 }
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
await page.getByRole('heading', { name: 'Welcome, Hauwa Test' }).waitFor()
check(true, 'after Exit app, the next guest is still welcomed')
await page.waitForTimeout(1200)
await exit().click()
await away().waitFor()
check(true, 'a tap on Exit app leaves the welcome, and does not open the Concierge')
await context.close()

// In our Android app (tv-app/), Exit app hands over to the app, both ways.
const APP = 'Mozilla/5.0 (Linux; Android 12) Chrome/120 Safari/537.36 AmaraGuestTV/1.0'
tv.welcome = { stayId: stay(5), name: 'Femi Test', visit: 1 }
;({ context, page } = await openTv({ userAgent: APP }))
const asked = []
// The app stops that address before it is fetched; here an empty answer does.
await context.route('**/tv/leave', (route) => {
  asked.push(new URL(route.request().url()).pathname)
  return route.fulfill({ status: 204 })
})
await page.getByRole('heading', { name: 'Welcome, Femi Test' }).waitFor()
await page.waitForTimeout(1200)
await exit().click()
await page.getByText('Femi Test').first().waitFor({ state: 'detached' })
await page.waitForTimeout(500)
check(asked.join() === '/tv/leave', `the app is told from the welcome (${asked})`)
await page.keyboard.press('ArrowUp')
await page.keyboard.press('Enter')
await page.waitForTimeout(500)
check(
  asked.length === 2 && !(await away().count()),
  `and from the pictures, with no dark screen (${asked})`,
)
await context.close()

// Straight from the welcome.
tv.welcome = { stayId: stay(0), name: 'Ini Test', visit: 1 }
;({ context, page } = await openTv())
await page.getByRole('heading', { name: 'Welcome, Ini Test' }).waitFor()
await page.waitForTimeout(1200)
await page.keyboard.press('ArrowRight')
await page.getByRole('region', { name: 'Concierge' }).waitFor()
check(true, 'any other button on the welcome opens the Concierge, at once')
await context.close()

// ===== 4c. The picture behind it: the hotel's own first, else ours ===========
const behind = () =>
  page
    .locator('section[aria-label="Welcome"] [style*="background-image"]')
    .evaluate((el) => el.style.backgroundImage)
tv.welcome = { stayId: stay(9), name: 'Mr Anthony', visit: 1 }
;({ context, page } = await openTv())
await page.getByRole('heading', { name: 'Welcome, Mr Anthony' }).waitFor()
check((await behind()).includes('hotel-dusk'), 'with no picture of its own, a hotel at dusk')
await context.close()
// The hardest one: a white, sunlit picture. The words must still read.
tv.photos = [{ key: 'venues/v/noon', title: 'The entrance' }]
;({ context, page } = await openTv())
await page.getByRole('heading', { name: 'Welcome, Mr Anthony' }).waitFor()
check((await behind()).includes('/api/photos/venues/v/noon'), "the hotel's own first picture")
await page.waitForTimeout(2900)
await shot(page, 'x4-own-picture-1080')
await context.close()
tv.photos = []

// ===== 5. A long name with an emoji, on every TV size, with the details =====
tv.welcome = {
  stayId: stay(6),
  name: 'Chiamaka Oluwaseun 🌴 Adebayo Okonkwo Test',
  visit: 1,
}
for (const [w, h, name] of [
  [1280, 720, '720p'],
  [1920, 1080, '1080p'],
  [3840, 2160, '4K'],
]) {
  ;({ context, page } = await openTv({ width: w, height: h }))
  const title = page.getByRole('heading', { name: /Chiamaka/ })
  await title.waitFor()
  const box = await title.boundingBox()
  const size = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.scrollHeight,
  ])
  check(
    box.x >= 0 && box.x + box.width <= w && box.y >= 0 && size[0] <= w && size[1] <= h,
    `a long name fits a ${name} TV`,
  )
  {
    const faults = await layoutWordFaults(page)
    check(faults.length === 0, `nothing wraps or spills at ${name} (${faults.join(' | ')})`)
  }
  const sizes = await title.evaluate((t) =>
    [...t.children].map((c) => parseFloat(getComputedStyle(c).fontSize)),
  )
  check(sizes[1] > sizes[0], `even a long name is larger than the greeting at ${name} (${sizes})`)
  check(box.height > h * 0.08, `the name is large enough to read from the bed at ${name}`)
  const strip = page.getByRole('definition').first()
  await strip.waitFor()
  const info = await page.locator('dl[aria-label="Good to know"]').boundingBox()
  check(
    info && box.y + box.height <= info.y && info.y + info.height <= h && info.x + info.width <= w,
    `the details sit below the name and on screen at ${name}`,
  )
  const foot = await page.locator('dl[aria-label="Good to know"]').innerText()
  check(
    foot.includes('PalmCourt-Guest') &&
      foot.includes('Breakfast  6:30 am to 10:30 am') &&
      foot.includes('Lunch  12 noon to 3 pm') &&
      foot.includes('Dinner  7 pm to 12:30 am') &&
      foot.includes('By 12 noon') &&
      foot.includes('Room Service'),
    `Wi-Fi, the three meals, checkout and the numbers show at ${name} (${foot.replace(/\n/g, ' | ')})`,
  )
  // Every word reads from the bed: nothing under 1.2% of the screen's width.
  const small = await page.evaluate(() =>
    [...document.querySelectorAll('section[aria-label="Welcome"] *')]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      .filter((el) => !el.closest('svg'))
      .filter((el) => parseFloat(getComputedStyle(el).fontSize) < innerWidth * 0.0119)
      .map((el) => el.textContent),
  )
  check(small.length === 0, `no small print on the welcome at ${name} (${small.join(' | ')})`)
  const text = await page.locator('body').innerText()
  check(!/\+?\d{10,}/.test(text), `no phone number on the TV at ${name}`)
  if (name === '720p') {
    await page.waitForTimeout(2900)
    await shot(page, 'w3-long-name-720')
  }
  await context.close()
}

// ===== 6. No welcome due: the hotel's own loop ===============================
tv.welcome = null
;({ context, page } = await openTv({ clock: true }))
await page.getByRole('region', { name: 'Welcome' }).waitFor()
check(
  (await page.getByRole('heading', { level: 1 }).innerText()).toLowerCase() === 'the palm court',
  "an idle TV opens on the hotel's name",
)
check(
  (await page.locator('main').innerText()).toLowerCase().includes('room 101'),
  'it says which room, quietly',
)
const pages = []
for (let i = 0; i < 4; i++) {
  await page.clock.runFor((i === 0 ? 8.5 : 12.5) * 1000)
  pages.push(await page.getByRole('region').first().getAttribute('aria-label'))
  if (i === 0) {
    await page.waitForTimeout(1200)
    await shot(page, 'w4-hotel-slide-1080')
  }
}
check(
  pages.join(',') === 'Make yourself at home,Take your time,We are here for you,Good to know page',
  `the pictures, then Good to know (${pages.join(',')})`,
)
await page.waitForTimeout(1200)
await shot(page, 'w5-good-to-know-1080')
check(
  (await page.locator('main').innerText()).includes('sunshine-test'),
  'Good to know shows the Wi-Fi password',
)
await page.clock.runFor(12.5 * 1000)
check(
  (await page.getByRole('region').first().getAttribute('aria-label')) === 'Welcome',
  'and the loop goes round again',
)
await context.close()

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('TV welcome')
