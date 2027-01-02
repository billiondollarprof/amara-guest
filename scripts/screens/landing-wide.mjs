// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/landing-wide.mjs: the landing page at every width, all the way down,
 * and the restaurant and lounge versions at four of them.
 *
 * Checks: nothing is wider than the screen from 320 to 1920; every word
 * arrives; rows line up; the first screen fits with its words clear of the TV;
 * the words are there with no scripts and with less motion.
 *
 * Usage: build web/, then: node scripts/screens/landing-wide.mjs [folder]
 */
import { browser, errors, go, open, site } from './landing-open.mjs'
import { check, finish, shotsFolder, wrongRows } from './lib.mjs'

const SHOTS = shotsFolder()

// ===== 1. Every width, the whole way down ====================================
// Four at a time.
async function down(path, width, height) {
  const wide = await open({ width, height, path })
  const sideways = await wide.evaluate(async () => {
    const all = document.documentElement
    for (let y = 0; y < all.scrollHeight; y += innerHeight * 0.7) {
      scrollTo({ top: y, behavior: 'instant' })
      // A busy computer draws late, and words arrive when a screen is drawn.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      await new Promise((r) => setTimeout(r, 60))
    }
    return all.scrollWidth - innerWidth
  })
  check(sideways <= 0, `${path} ${width}: nothing wider than the screen`)
  const hidden = await wide.evaluate(() => {
    const words = [...document.querySelectorAll('main h2, main h3, main p, main dt')]
    return words.filter((el) => (!el.closest('[data-r]:not([data-in])') ? false : true)).length
  })
  check(hidden === 0, `${path} ${width}: every word has arrived (${hidden} still hidden)`)
  // The four asks are big tiles, two and two, as on the TV; the rest are rows.
  const rows = (await wrongRows(wide)).filter(
    (fault) => !/Two more towels|Two grilled|A bottle of cognac/.test(fault),
  )
  check(rows.length === 0, `${path} ${width}: rows line up ${rows.slice(0, 2).join(' | ')}`)
  await wide.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await wide.waitForTimeout(1200)
  const clear = await wide.evaluate(() => {
    const box = (el) => el.getBoundingClientRect()
    const h1 = document.querySelector('h1')
    const tvBox = box(document.querySelector('#top [class*="screen"], #top [class*="board"]'))
    const foot = [...document.querySelectorAll('#top [class*="acts"] > *')].map(
      (a) => box(a).bottom,
    )
    const capsule = box(document.querySelector('header > div')).bottom
    const h = box(h1)
    const apart = h.bottom <= tvBox.top + 6 || h.right <= tvBox.left
    return { apart, free: h.top >= capsule - 2, fits: Math.max(...foot.slice(0, 2)) <= innerHeight }
  })
  check(
    clear.apart && clear.fits && clear.free,
    `${path} ${width}: the first screen fits, words clear of the TV and the bar`,
  )
  await wide.screenshot({ path: `${SHOTS}/landing6-${path.replaceAll('/', '')}${width}.png` })
  // They check in, and press the button that shows the stays.
  await wide.waitForTimeout(3000)
  await wide.getByRole('button', { name: /as a guest$/ }).click()
  const card = wide.getByRole('dialog').first()
  await card.getByLabel('Your name').fill('Ada')
  await card.getByLabel(/^The name of your/).fill('The Grand Palm Resort Abuja')
  await card.locator('button[type="submit"]').click()
  await wide.waitForTimeout(4200)
  await wide.getByRole('button', { name: /^(See their next stay|Change the)/ }).click()
  await wide.waitForTimeout(2400)
  const stays = await wide.evaluate(() => {
    const box = (el) => el.getBoundingClientRect()
    const tvBox = box(document.querySelector('#top [class*="screen"], #top [class*="board"]'))
    const head = box(document.querySelector('#welcome h2'))
    const parts = [
      ...document.querySelectorAll('#welcome h2, #welcome p, #welcome a, #welcome button'),
    ]
    const foot = Math.max(...parts.map((el) => box(el).bottom))
    return {
      apart: head.top >= tvBox.bottom - 1 || head.right <= tvBox.left,
      fits: foot <= innerHeight && tvBox.right <= innerWidth && tvBox.left >= 0,
      room: Math.round(innerHeight - foot),
    }
  })
  check(
    stays.apart && stays.fits,
    `${path} ${width}: the stays fit one screen, clear of the TV (${JSON.stringify(stays)})`,
  )
  const crooked = (await wrongRows(wide)).filter(
    (fault) => !/Two more towels|Two grilled|A bottle of cognac/.test(fault),
  )
  check(
    crooked.length === 0,
    `${path} ${width}: the stays line up ${crooked.slice(0, 2).join(' | ')}`,
  )
  await wide.screenshot({ path: `${SHOTS}/landing7-${path.replaceAll('/', '')}${width}.png` })
  await wide.context().close()
}
const SIZES = [
  [320, 568],
  [360, 640],
  [360, 740],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1920, 1080],
]
// A restaurant and a lounge: the narrowest, a phone, on its side, and a computer.
const all = SIZES.map((size) => ['/', ...size])
for (const path of ['/restaurants/', '/lounges/'])
  for (const at of [0, 3, 4, 7]) all.push([path, ...SIZES[at]])
await Promise.all(
  [0, 1, 2, 3].map(async (lane) => {
    for (let i = lane; i < all.length; i += 4) await down(...all[i])
  }),
)

// ===== 2. No scripts, and no motion ==========================================
const plain = await open({ javaScriptEnabled: false })
check(
  (await plain
    .locator('[data-r]')
    .evaluateAll((els) => els.every((el) => getComputedStyle(el).opacity === '1'))) === true,
  'with no scripts every word is there',
)
await plain.waitForTimeout(6200)
check(
  (await plain
    .locator('#top [class*="leaf"]')
    .evaluateAll((els) => els.every((el) => getComputedStyle(el).opacity === '0'))) === true,
  'and the doors open by themselves',
)
const calm = await open({ reducedMotion: 'reduce' })
check(
  (await calm.locator('[data-live]').count()) === 0 &&
    (await calm.getByText('Your suite is ready').isVisible()) === false,
  'with reduced motion: no doors, no standing page',
)
await go(calm, 'ai')
const answer = calm.getByText('Three guests mentioned')
check(
  (await answer.locator('..').evaluate((el) => getComputedStyle(el).opacity)) === '1',
  'with reduced motion the answer is simply there',
)
check(errors.length === 0, `no errors (${errors.slice(0, 2).join(' | ')})`)

await browser.close()
site.close()
finish('landing page, every width')
