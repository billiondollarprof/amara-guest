// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv-areas.mjs: what the TVs in a hotel's areas show, with a fake
 * clock. The restaurant: its menu, each dish's picture in turn with its name
 * lit, then its own pictures; with no menu, our food picture and no price. The
 * gym: pictures and the code, and no key opens the Concierge. An advert TV:
 * the adverts, whole, and nothing over them.
 */
import { check, chromium, finish, json, layoutWordFaults, serve, shotsFolder } from './lib.mjs'
import { photograph, readPicture } from './scan-code.mjs'
import { readFileSync } from 'node:fs'

const SHOTS = shotsFolder()
const site = serve()
const CODE = 'fedcba9876543210fedcba9876543210'
const PICTURE = new URL('../../web/public/img/', import.meta.url).pathname
const dish = (section, name, priceMinor, photo = null) => ({
  section,
  name,
  priceMinor,
  note: null,
  photo,
})
const tv = { area: 'gym', room: 'Gym', photos: [], dishes: [] }
const browser = await chromium.launch()
const errors = []
async function openTv(set, width = 1920, height = 1080) {
  Object.assign(tv, { photos: [], dishes: [] }, set)
  const context = await browser.newContext({ viewport: { width, height } })
  await context.addInitScript(() =>
    localStorage.setItem('amara-guest-tv-token', 'tv3'.padEnd(43, 'x')),
  )
  await context.route(`${site.base}/api/**`, (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === '/api/tv/me')
      return json(route, {
        paired: true,
        venue: { name: 'The Palm Court' },
        room: { number: tv.room, name: null },
        welcome: null,
      })
    if (path === '/api/tv/show')
      return json(route, {
        kind: 'hotel',
        area: tv.area,
        thankYouMinutes: 60,
        currency: 'NGN',
        opinionsDue: false,
        opinionsCode: CODE,
        details: { wifiName: 'Palm', wifiPassword: 'x', dial: [] },
        photos: tv.photos,
        dishes: tv.dishes,
      })
    if (path.startsWith('/api/photos/'))
      return route.fulfill({
        contentType: 'image/webp',
        body: readFileSync(`${PICTURE}${path.split('/').pop()}.webp`),
      })
    return json(route, { error: 'not_found' }, 404)
  })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install()
  await page.goto(`${site.base}/tv/`)
  return { context, page }
}
const seconds = (page, s) => page.clock.runFor(s * 1000)
const region = (page, name) => page.getByRole('region', { name })
const shot = async (page, name) => {
  await page.waitForTimeout(1700)
  await page.screenshot({ path: `${SHOTS}/${name}.png` })
}
const code = (page) => page.getByRole('img', { name: 'QR code for Private Opinions' })
const clear = async (page, what) => {
  const faults = await layoutWordFaults(page)
  check(faults.length === 0, `${what}: nothing wraps or spills (${faults.join(' | ')})`)
}

// ===== 1. The restaurant, with a menu and two dishes' pictures ===============
const menu = [
  dish('Mains', 'Jollof rice', 450000, 'dining'),
  dish('Mains', 'Pepper soup', 500000),
  dish('Mains', 'Grilled croaker', 900000, 'reception'),
]
let { context, page } = await openTv({
  area: 'restaurant',
  room: 'Restaurant',
  dishes: menu,
  photos: [{ key: 'hotel-dusk', title: 'The terrace', label: 'restaurant' }],
})
await region(page, 'Welcome').waitFor()
check(!(await code(page).count()), 'the opening name stands alone')
await seconds(page, 8.5)
await region(page, 'Menu, Mains').waitFor()
check((await code(page).getAttribute('data-qr')) === `${site.base}/o/?c=${CODE}`, 'its own code')
const size = await code(page).locator('xpath=..').boundingBox()
check(size.width >= 1920 * 0.2, `big enough to scan from a table (${Math.round(size.width)})`)
const showing = () =>
  page.locator('main > div[class*="dishPhoto"] div').last().getAttribute('style')
const lit = () => page.locator('[class*="lit"]').innerText()
check(
  (await showing()).includes('/dining') && (await lit()) === 'Jollof rice',
  'the first dish’s picture, its name lit',
)
await shot(page, 'ta1-menu-1080')
// Once the card has faded in; read below, as the pictures' clock runs on.
const picture = await photograph(code(page))
await clear(page, 'the menu')
const price = await page.getByText('₦9,000').boundingBox()
const corner = await page.getByRole('complementary').boundingBox()
check(price.x + price.width < corner.x, 'the code covers no price')
const name = await page.locator('main > p[class*="room"]').boundingBox()
const dashes = await page.locator('main > p[class*="dashes"]').boundingBox()
check(
  Math.abs(corner.x + corner.width - 0.94 * 1920) < 2 && name.x < corner.x + corner.width,
  'its right edge is on the screen’s own margin',
)
check(
  Math.abs(corner.y + corner.height - dashes.y - dashes.height) < 2,
  'and it stands on the same line as the dashes',
)
await seconds(page, 6)
check(
  (await showing()).includes('/reception') && (await lit()) === 'Grilled croaker',
  'then the next dish with one',
)
await seconds(page, 6)
await region(page, 'The terrace').waitFor()
check(true, 'after the menu, the restaurant’s own picture')
await shot(page, 'ta2-own-1080')
await page.keyboard.press('Enter')
await page.waitForTimeout(300)
check(!(await page.getByText('Concierge').count()), 'no key opens a Concierge')
await context.close()
check(
  (await readPicture(browser, picture)) === `${site.base}/o/?c=${CODE}`,
  'a phone reads the code, small, tilted and a little soft',
)

// ===== 2. No menu and no pictures yet ========================================
for (const [area, room] of [
  ['restaurant', 'Restaurant'],
  ['bar', 'Bar'],
]) {
  ;({ context, page } = await openTv({ area, room }))
  await region(page, 'Welcome').waitFor()
  await seconds(page, 8.5)
  check(!(await page.locator('main').innerText()).includes('₦'), `${area}: our picture, no price`)
  if (area === 'restaurant') await shot(page, 'ta3-default-1080')
  await clear(page, `${area}, empty`)
  await context.close()
}

// ===== 3. The gym ============================================================
;({ context, page } = await openTv({
  area: 'gym',
  room: 'Gym',
  photos: [
    { key: 'hotel-dusk', title: 'Open from 6 am', label: 'gym' },
    { key: 'arrival', title: null, label: 'lobby' },
  ],
}))
await region(page, 'Welcome').waitFor()
await shot(page, 'ta4-gym-name-1080')
await seconds(page, 8.5)
await region(page, 'Open from 6 am').waitFor()
await shot(page, 'ta5-gym-1080')
await clear(page, 'the gym')
check(await code(page).isVisible(), 'the code stays up')
for (const key of ['Enter', 'ArrowUp', 'ArrowDown']) await page.keyboard.press(key)
await page.waitForTimeout(300)
check(!/concierge|exit/i.test(await page.locator('body').innerText()), 'no Concierge, no Exit app')
await context.close()

// ===== 4. An advert TV =======================================================
;({ context, page } = await openTv({
  area: 'adverts',
  room: 'Adverts',
  photos: [
    { key: 'arrival', title: 'Sunday brunch', label: 'adverts' },
    { key: 'dining', title: null, label: 'adverts' },
  ],
}))
const advert = page.locator('main img')
await advert.waitFor()
check((await advert.getAttribute('src')).endsWith('/arrival'), 'it opens on the first advert')
check((await advert.boundingBox()).height === 1080, 'the advert fills the height')
await shot(page, 'ta6-advert-1080')
check(
  (await page.locator('main').innerText()).trim() === '' && !(await code(page).count()),
  'nothing is written over an advert',
)
await seconds(page, 12.5)
check((await advert.getAttribute('src')).endsWith('/dining'), 'then the next')
await seconds(page, 12.5)
check((await advert.getAttribute('src')).endsWith('/arrival'), 'and round again')
await context.close()
// None yet: the hotel's own pictures, as pictures.
;({ context, page } = await openTv({
  area: 'adverts',
  room: 'Adverts',
  photos: [{ key: 'hotel-dusk', title: 'The pool', label: null }],
}))
await region(page, 'Welcome').waitFor()
await seconds(page, 8.5)
await region(page, 'The pool').waitFor()
check(true, 'with no advert, the hotel’s pictures')
await context.close()

// ===== 5. Small and large TVs ================================================
for (const [w, h] of [
  [1280, 720],
  [3840, 2160],
]) {
  ;({ context, page } = await openTv(
    { area: 'restaurant', room: 'The Terrace Restaurant', dishes: menu },
    w,
    h,
  ))
  await region(page, 'Welcome').waitFor()
  await seconds(page, 8.5)
  await region(page, 'Menu, Mains').waitFor()
  await page.waitForTimeout(1200)
  await clear(page, `${w} wide`)
  const box = await page.getByRole('complementary').boundingBox()
  check(box.x + box.width <= w && box.y + box.height <= h, `the code is whole at ${w}`)
  if (w === 1280) await shot(page, 'ta7-menu-720')
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('area TVs')
