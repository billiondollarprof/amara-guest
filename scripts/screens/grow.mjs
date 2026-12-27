// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/grow.mjs: the staff screens grow with a big screen.
 *
 * Checks: on phones, tablets and laptops the base size is 16, so nothing
 * changes there; on bigger screens it grows, the page fills most of the
 * width, Home's list still ends on the screen, a pop-up window grows and fits,
 * and no screen scrolls sideways; the TV and the guest's page do not grow.
 *
 * Why: Anthony, 2026-12-26: "is there a way where the sizes of the button,
 * the appearance of the dashboard, and all sections actually adapt to the
 * screen size, no matter how big it is? So things are not just cropped in
 * the middle." How it works: web/postcss-grow.cjs, web/app/globals.css.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/grow.mjs [folder for screenshots]
 *
 * Never: loosen the 16 for the smaller screens.
 */
import { check, chromium, finish, serve, shotsFolder, signedIn, SUPA } from './lib.mjs'
import { newHotel } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const browser = await chromium.launch()
const errors = []
async function open(width, height) {
  const context = await browser.newContext({ viewport: { width, height } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, newHotel().answer)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}
const base = (page) =>
  page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))
const home = async (page) => {
  await page.goto(`${site.base}/home/`)
  await page.getByText(/guests arrived in the last 7 days/).waitFor()
  await page.getByText('Bola Test').waitFor()
}

// ===== 1. Up to a laptop: as designed ========================================
for (const [width, height] of [
  [320, 640],
  [390, 844],
  [820, 1180],
  [1180, 820],
  [1366, 768],
  [1440, 900],
]) {
  const page = await open(width, height)
  await home(page)
  const size = await base(page)
  check(size === 16, `${width} by ${height}: the sizes as designed (${size})`)
  await page.context().close()
}

// ===== 2. Bigger: everything grows, and still fits ===========================
const PLACES = ['check-ins', 'in-house', 'gold-list', 'rooms', 'requests', 'history', 'opinions']
const MORE = ['admin', 'team', 'details', 'services', 'menu', 'automations']
await Promise.all(
  [
    [1920, 950, 0.85],
    [1920, 1200, 0.85],
    [2560, 1300, 0.85],
    [3840, 2000, 0.85],
    [3440, 1300, 0.6],
  ].map(async ([width, height, share]) => {
    const page = await open(width, height)
    await home(page)
    const size = await base(page)
    check(size >= 19.9, `${width} by ${height}: the sizes grow (${size.toFixed(1)})`)
    const keys = await page.getByRole('navigation', { name: 'Quick actions' }).boundingBox()
    check(
      keys.width / width > share - 0.1,
      `${width}: the buttons use the screen (${Math.round((100 * keys.width) / width)}%)`,
    )
    const last = await page.getByText(/guests arrived in the last 7 days/).boundingBox()
    check(
      last.y + last.height <= height,
      `${width} by ${height}: Home shows down to the chart's comment (${Math.round(last.y + last.height)})`,
    )
    for (const place of [...PLACES, ...MORE]) {
      await page.goto(`${site.base}/${place}/`)
      await page.getByRole('heading', { level: 1 }).first().waitFor()
      await page.waitForTimeout(250)
      const wide = await page.evaluate(() => document.documentElement.scrollWidth)
      if (wide > width) check(false, `${place} scrolls sideways at ${width} (${wide})`)
      if (width === 2560) await page.screenshot({ path: `${SHOTS}/w-${place}-2560.png` })
    }
    check(true, `${width}: walked ${PLACES.length + MORE.length} screens`)
    // A window over the page.
    await page.goto(`${site.base}/in-house/`)
    await page
      .getByRole('button', { name: /Bola Test/ })
      .first()
      .click()
    const box = await page.getByRole('dialog').first().boundingBox()
    check(
      box.y >= 0 && box.y + box.height <= height && box.width >= 20 * size,
      `${width}: a guest's window grows and fits (${Math.round(box.width)} by ${Math.round(box.height)})`,
    )
    if (width === 2560) await page.screenshot({ path: `${SHOTS}/w-window-2560.png` })
    await page.context().close()
  }),
)

// ===== 3. The TV and the guest's own page keep their own sizes ===============
{
  const page = await open(1920, 1080)
  for (const path of ['/tv/', '/o/']) {
    await page.goto(`${site.base}${path}`)
    await page.waitForTimeout(400)
    check((await base(page)) === 16, `${path} does not grow with the staff screens`)
  }
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('grow')
