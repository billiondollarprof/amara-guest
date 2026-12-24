// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/insights.mjs: use Insights, the Arrivals chart, with made up counts.
 *
 * Checks: it opens from the bar, the total and the change are right, each
 * period, reading one slot by hover and by the arrow keys, the note, a chart
 * that cannot load says so, a job that never sees guests is sent Home, and
 * the chart fits its card from 320 to 1920.
 *
 * Why: Anthony, 2026-12-23: the chart moved off Home to a place of its own.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/insights.mjs [folder for screenshots]
 *
 * Never: use a real hotel's numbers.
 */
import { check, chromium, finish, serve, shotsFolder, signedIn, SUPA } from './lib.mjs'
import { newHotel } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const db = newHotel()
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, db.answer)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png` })

// ===== 1. The chart ==========================================================
await page.goto(`${site.base}/home/`)
await page
  .locator('nav[aria-label="Screens"]:visible')
  .getByRole('link', { name: 'Insights' })
  .click()
await page.waitForURL('**/insights/')
await page.getByRole('heading', { level: 1, name: 'Insights' }).waitFor()
check(true, 'the bar opens Insights')
const arrivals = page.locator('section[aria-labelledby="arrivals"]')
await arrivals.locator('svg').waitFor()
const total = () => arrivals.locator('span').filter({ hasText: /^\d+$/ }).first().innerText()
check((await total()) === '18', 'Arrivals: 18 in the last 7 days')
check((await arrivals.innerText()).includes('▲ 13%'), 'up 13 per cent on the 7 days before')
const note = await arrivals.locator('p').last().innerText()
check(
  /^18 guests arrived in the last 7 days, up 13 per cent on the 7 days before\. Busiest on \w+day, with 6\.$/.test(
    note,
  ),
  `the note reads true (${note})`,
)
check(
  (await arrivals.getByRole('img').getAttribute('aria-label')) === note,
  'the chart tells a screen reader the same as the note',
)
for (const [label, sum, words] of [
  ['Year', '691', 'last 12 months'],
  ['Month', '60', 'last 30 days'],
  ['Week', '18', 'last 7 days'],
]) {
  await arrivals.getByRole('button', { name: label, exact: true }).click()
  await arrivals.getByText(`Check-Ins, ${words}`).waitFor()
  const pressed = await arrivals
    .getByRole('button', { name: label, exact: true })
    .getAttribute('aria-pressed')
  if (sum) await arrivals.getByText(sum, { exact: true }).waitFor()
  check(pressed === 'true', `${label} shows ${words}${sum ? `, ${sum} guests` : ''}`)
}
// Hover or touch reads one slot; the arrow keys move along.
const plot = arrivals.getByRole('img')
const box = await plot.boundingBox()
await page.mouse.move(box.x + box.width - 12, box.y + box.height / 2)
const read = await arrivals.locator('p[aria-live]').innerText()
check(/: 1 guest, 3 the 7 days before$/.test(read), `hovering the last day reads it (${read})`)
await plot.focus()
await page.keyboard.press('ArrowLeft')
check(
  /: 6 guests, 3 the 7 days before$/.test(await arrivals.locator('p[aria-live]').innerText()),
  'the left arrow moves to the day before',
)
await page.keyboard.press('Tab')
await shot('in1-phone')

// ===== 2. It cannot load =====================================================
db.arrivalsFail = true
await page.reload()
await arrivals.getByText('The chart did not load. Please try again.').waitFor()
check(true, 'a chart that cannot load says so')
db.arrivalsFail = false
await arrivals.getByRole('button', { name: 'Try again' }).click()
await arrivals.getByText('18', { exact: true }).waitFor()
check(true, 'Try again loads it')

// ===== 3. Widths =============================================================
for (const width of [320, 360, 390, 768, 1024, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/insights/`)
  await arrivals.locator('svg').waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  const fits = await page.locator('section[aria-labelledby="arrivals"]').evaluate((card) => {
    const svg = card.querySelector('svg')
    return !!svg && svg.getBoundingClientRect().right <= card.getBoundingClientRect().right
  })
  check(fits, `the chart fits its card at ${width}`)
  // Every period button whole inside the card, its word not cut.
  const whole = await page.locator('section[aria-labelledby="arrivals"]').evaluate((card) => {
    const edge = card.getBoundingClientRect()
    return [...card.querySelectorAll('[aria-label="Period"] button')].every((b) => {
      const r = b.getBoundingClientRect()
      return r.left >= edge.left && r.right <= edge.right && b.scrollWidth <= b.clientWidth
    })
  })
  check(whole, `Week, Month and Year all show whole at ${width}`)
  if (width === 1280) await shot('in2-desktop')
}

// ===== 4. Not for a job that never sees guests ===============================
db.role = 'kitchen'
await page.goto(`${site.base}/insights/`)
await page.waitForURL('**/home/')
check(true, 'a typed /insights/ sends the kitchen Home')

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('insights')
