// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/sign-in-photos.mjs: the moving hotel pictures behind the sign in
 * card, checked in a real browser.
 *
 * Why: Anthony, 2026-12-15: the pictures must move, zoom and take turns as
 * in Rhema, and fill the whole screen on his iPhone with no white at the
 * top or bottom. This checks both, at 320, 390, 768, 1280 and as an iPhone.
 *
 * Usage: build web/ first, then: node scripts/screens/sign-in-photos.mjs
 * [folder for screenshots]
 */
import { chromium, check, finish, serve, shotsFolder, SUPA } from './lib.mjs'
import { createRequire } from 'node:module'

const { devices } = createRequire(import.meta.url)('playwright')
const SHOTS = shotsFolder()
const { base, close } = serve()
const browser = await chromium.launch()

// Nobody is signed in: Supabase answers nothing.
const openSignIn = async (options) => {
  const context = await browser.newContext(options)
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route(`${SUPA}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  )
  await page.goto(`${base}/sign-in/`)
  await page.getByRole('heading', { name: 'Sign in' }).waitFor()
  return { context, page, errors }
}

// What is on screen: does the picture layer cover it, what colour is the
// page behind, which picture shows, and is the card above the pictures.
const measure = (page) =>
  page.evaluate(() => {
    const layer = document.querySelector('[data-photo]')
    const box = layer.getBoundingClientRect()
    const shown = [...layer.querySelectorAll('img')].filter(
      (img) => Number(getComputedStyle(img).opacity) > 0,
    )
    const card = document.querySelector('main section').getBoundingClientRect()
    const onTop = document.elementFromPoint(card.left + card.width / 2, card.top + 20)
    return {
      covers: box.top <= 0 && box.left <= 0 && box.bottom >= innerHeight && box.right >= innerWidth,
      html: getComputedStyle(document.documentElement).backgroundColor,
      body: getComputedStyle(document.body).backgroundColor,
      photo: layer.dataset.photo,
      shown: shown.length,
      cardOnTop: Boolean(onTop?.closest('main section')),
      sideways: document.documentElement.scrollWidth > innerWidth,
      transform: getComputedStyle(layer.querySelector('img')).transform,
    }
  })

const EMERALD = 'rgb(8, 42, 32)'

// ===== 1. Every size: the pictures fill the screen, no ivory behind =====
const SIZES = [
  ['320', { viewport: { width: 320, height: 640 } }],
  ['390', { viewport: { width: 390, height: 844 } }],
  ['768', { viewport: { width: 768, height: 1024 } }],
  ['1280', { viewport: { width: 1280, height: 800 } }],
  ['iphone', devices['iPhone 15 Pro']],
]
for (const [name, options] of SIZES) {
  const { context, page, errors } = await openSignIn(options)
  const now = await measure(page)
  check(now.covers, `${name}: the pictures cover the whole screen`)
  check(
    now.html === EMERALD && now.body === EMERALD,
    `${name}: the page behind is emerald, not white`,
  )
  check(now.photo === 'reception' && now.shown === 1, `${name}: the first picture shows`)
  check(now.cardOnTop, `${name}: the sign in card sits above the pictures`)
  check(!now.sideways, `${name}: nothing goes off the side`)
  await page.screenshot({ path: `${SHOTS}/sign-in-photos-${name}.png` })
  // The browser bars shrink as a phone scrolls: the layer still covers.
  if (name === 'iphone') {
    await page.setViewportSize({ width: 393, height: 852 })
    check((await measure(page)).covers, 'iphone: still covered when the bars hide')
  }
  check(errors.length === 0, `${name}: no page errors ${errors.join(' | ')}`)
  await context.close()
}

// ===== 2. The pictures move, then take turns =====
{
  const { context, page } = await openSignIn({ viewport: { width: 390, height: 844 } })
  const first = (await measure(page)).transform
  await page.waitForTimeout(1500)
  check((await measure(page)).transform !== first, 'the picture on show zooms and drifts')
  await page.waitForFunction(
    () => document.querySelector('[data-photo]').dataset.photo === 'arrival',
    null,
    { timeout: 12000 },
  )
  check(true, 'after its turn, the next picture (arrival) comes in')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${SHOTS}/sign-in-photos-crossfade.png` })
  const during = await measure(page)
  check(during.shown === 2, 'during the fade both pictures are there, so no plain green shows')
  check(
    await page.getByLabel('Your work email').isVisible(),
    'the email box stays usable while pictures change',
  )

  // Tab hidden: the turns stop.
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForTimeout(9500)
  check((await measure(page)).photo === 'arrival', 'a hidden tab stops the turns')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.waitForFunction(
    () => document.querySelector('[data-photo]').dataset.photo === 'dining',
    null,
    { timeout: 12000 },
  )
  check(true, 'back on the tab, the turns start again')
  await context.close()
}

// ===== 3. Less motion asked for: the first picture, still =====
{
  const { context, page } = await openSignIn({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  const first = await measure(page)
  await page.waitForTimeout(9000)
  const later = await measure(page)
  check(later.photo === 'reception', 'less motion: no turns')
  check(first.transform === later.transform, 'less motion: the picture does not move')
  await context.close()
}

// ===== 4. The unlock screen gets the same pictures =====
// (sign-in.mjs walks the unlock step itself; this only confirms the layer is
// part of the page every step shares.)
{
  const { context, page } = await openSignIn({ viewport: { width: 1280, height: 800 } })
  check(
    (await page.locator('main [data-photo]').count()) === 1,
    'the pictures are part of the sign in page every step uses',
  )
  await context.close()
}

await browser.close()
close()
finish('sign in pictures')
