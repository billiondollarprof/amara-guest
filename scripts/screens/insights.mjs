// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/insights.mjs: use the Arrivals chart on Home, with made up counts.
 *
 * Checks: the total and the change are right, each period, reading one slot by
 * hover and by the arrow keys, the note, a chart that cannot load says so,
 * it fits its card from 320 to 1920, the first screenful holds everything
 * down to the comment on every size, also under the red banner, and a job
 * that never sees guests has no chart.
 *
 * Why: Anthony, 2026-12-26: the chart back on Home, one panel with the
 * numbers, and only In house now below the fold.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/insights.mjs [folder for screenshots]
 *
 * Never: use a real hotel's numbers.
 */
import { check, chromium, finish, serve, shotsFolder, signedIn, SUPA } from './lib.mjs'
import { ago, newHotel, stays } from './hotel.mjs'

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
const arrivals = page.locator('section[aria-labelledby="arrivals"]')
await arrivals.locator('svg').waitFor()
const total = () => arrivals.locator('span').filter({ hasText: /^\d+$/ }).first().innerText()
check((await total()) === '18', 'Arrivals: 18 in the last 7 days')
check((await arrivals.innerText()).includes('▲ 13%'), 'up 13 per cent on the 7 days before')
const note = await arrivals.locator('p').last().innerText()
check(
  /^18 guests arrived in the last 7 days, up 13% on the 7 days before\. Busiest on \w+day, with 6\.$/.test(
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
  await arrivals.getByText(new RegExp(`arrived in the ${words}`)).waitFor()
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
const tall = async () => Math.round((await arrivals.boundingBox()).height)
const read = await arrivals.locator('p[aria-live]').innerText()
const whileReading = await tall()
check(/: 1 guest, 3 the 7 days before$/.test(read), `hovering the last day reads it (${read})`)
await plot.focus()
await page.keyboard.press('ArrowLeft')
check(
  /: 6 guests, 3 the 7 days before$/.test(await arrivals.locator('p[aria-live]').innerText()),
  'the left arrow moves to the day before',
)
await page.keyboard.press('Tab')
await page.mouse.move(1, 1)
await arrivals.getByText(note).waitFor()
check((await tall()) === whileReading, 'reading a day does not change the height of the panel')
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
  await page.goto(`${site.base}/home/`)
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

// ===== 4. The first screenful (Anthony, 2026-12-26) =========================
// The greeting, the buttons, the numbers and the chart down to its comment
// show without scrolling, and In house now comes after them.
async function fold(width, height, red) {
  const p = await context.newPage()
  await p.setViewportSize({ width, height })
  await p.goto(`${site.base}/home/`)
  const card = p.locator('section[aria-labelledby="arrivals"]')
  const words = card.locator('p').last()
  await words.waitFor()
  await card.locator('svg').first().waitFor()
  await p.locator('section[aria-labelledby="in-house"]').waitFor()
  if (red) await p.getByText(/waiting for your action/).waitFor()
  await p.waitForTimeout(700)
  const m = await p.evaluate(() => {
    const box = (e) => document.querySelector(e).getBoundingClientRect()
    const bar = [...document.querySelectorAll('nav[aria-label="Screens"]')]
      .map((n) => n.getBoundingClientRect())
      .find((r) => r.height > 0 && r.width > r.height)
    const card = document.querySelector('section[aria-labelledby="arrivals"]')
    return {
      edge: bar ? bar.top : innerHeight,
      note: [...card.querySelectorAll('p')].at(-1).getBoundingClientRect().bottom,
      panel: card.getBoundingClientRect().bottom,
      house: box('section[aria-labelledby="in-house"]').top,
      plot: card.querySelector('svg').getBoundingClientRect().height,
    }
  })
  await p.close()
  const at = `${width} by ${height}${red ? ' under the red banner' : ''}`
  check(m.note <= m.edge, `${at}: down to the comment (${Math.round(m.note)} of ${m.edge})`)
  check(m.house > m.panel, `${at}: In house now comes after the panel`)
  check(m.plot >= 48, `${at}: the chart is still a chart (${Math.round(m.plot)})`)
}
const ON_ITS_OWN = [
  [360, 640],
  [375, 667],
  [390, 664],
  [390, 844],
  [430, 932],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1180, 820],
  [1280, 600],
  [1366, 650],
  [1440, 900],
  [1920, 950],
  [2560, 1300],
  [3840, 2000],
]
for (let i = 0; i < ON_ITS_OWN.length; i += 3)
  await Promise.all(ON_ITS_OWN.slice(i, i + 3).map(([w, h]) => fold(w, h, false)))
db.role = 'front_desk'
db.requests = [
  {
    id: 'rq-1',
    stay_id: stays[0].id,
    kind: 'towels',
    choice: null,
    items: null,
    asked_at: ago(0.1),
    done_at: null,
    room: { number: '101', name: null },
  },
]
for (const [w, h] of [
  [390, 844],
  [768, 1024],
  [1366, 650],
  [1920, 950],
])
  await fold(w, h, true)

// ===== 5. Not for a job that never sees guests ===============================
db.role = 'kitchen'
db.requests = []
await page.goto(`${site.base}/home/`)
await page.getByRole('navigation', { name: 'Quick actions' }).waitFor()
await page.waitForTimeout(500)
check((await arrivals.count()) === 0, 'the kitchen has no chart')

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('insights')
