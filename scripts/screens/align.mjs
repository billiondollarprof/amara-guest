// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/align.mjs: everything lines up, measured on every staff screen.
 *
 * Why: Anthony, 2026-12-14: "make sure that things are well aligned, that
 * make sure that nothing is drifting away from the screen." The rules are
 * in docs/rules/LAYOUT.md; the measurer is scripts/align/alignRules.cjs,
 * copied unchanged from Rhema so both projects measure the same way.
 *
 * What it does: opens each screen in SCREENS below as the made up hotel
 * (screens/hotel.mjs), or the made up restaurant for a restaurant's
 * screens, at 320, 390, 768, 1280 and 1920 wide, presses what
 * the screen says to press first (a room, to open its window), then
 * measures. It also fails anything wider than the screen, and any text
 * cut off at the right edge. Each fault is one plain line.
 *
 * Usage: build web/ (as for the other screen checks), then
 *   node scripts/screens/align.mjs
 *
 * Never: mark a real fault data-align-skip to get green.
 */
import { createRequire } from 'node:module'
import {
  check,
  chromium,
  finish,
  serve,
  signedIn,
  spilledText,
  SUPA,
  wrappedMoney,
  wrappedText,
  cutFaults,
} from './lib.mjs'
import { newHotel, newRestaurant } from './hotel.mjs'
import { longValues } from './long.mjs'

const { alignmentFaults } = createRequire(import.meta.url)('../align/alignRules.cjs')
const site = serve()

// ===== 1. The screens, and what to press first ===============================
const SCREENS = [
  { path: '/home/', ready: 'rooms in use today' },
  { path: '/insights/', ready: 'guests arrived in the last 7 days' },
  { path: '/check-ins/', ready: 'rooms in use' },
  { path: '/check-ins/', ready: 'rooms in use', press: '102', as: 'check in window' },
  { path: '/check-ins/', ready: 'rooms in use', press: '101', as: 'check out window' },
  { path: '/rooms/', ready: 'Add rooms' },
  { path: '/rooms/', ready: 'Add rooms', press: '101', as: 'room window' },
  { path: '/in-house/', ready: 'Find a guest' },
  { path: '/in-house/', ready: 'Find a guest', press: '103', as: 'guest window' },
  { path: '/gold-list/', ready: '2 guests' },
  { path: '/history/', ready: 'Count the cash in hand' },
  { path: '/opinions/', ready: 'Needs attention (1)' },
  { path: '/requests/', ready: 'No requests yet' },
  { path: '/details/', ready: 'What guests are told' },
  { path: '/removed/', ready: 'then it goes for good' },
  { path: '/admin/?tab=rooms', ready: 'Add rooms', as: 'admin rooms' },
  { path: '/admin/?tab=details', ready: 'What guests are told', as: 'admin details' },
  { path: '/admin/?tab=removed', ready: 'then it goes for good', as: 'admin removed' },
  { path: '/admin/?tab=services', ready: 'What we can build for you', as: 'admin services' },
  { path: '/admin/?tab=automations', ready: 'Coming soon', as: 'admin automations' },
  { path: '/services/', ready: 'What we can build for you' },
  { path: '/automations/', ready: 'Coming soon' },
  // A restaurant's own screens, as The Saffron Table.
  { path: '/home/', ready: 'screens paired', restaurant: true, as: 'restaurant' },
  { path: '/menu/', ready: 'Add a dish', restaurant: true },
  { path: '/menu/', ready: 'Add a dish', restaurant: true, press: 'Jollof', as: 'dish window' },
  { path: '/rooms/', ready: 'Add screens', restaurant: true, as: 'restaurant' },
  { path: '/details/', ready: 'Thank-you', restaurant: true, as: 'restaurant' },
  { path: '/removed/', ready: 'then it goes for good', restaurant: true, as: 'restaurant' },
  { path: '/opinions/', ready: 'No opinions yet', restaurant: true, as: 'restaurant' },
]
const WIDTHS = [320, 390, 768, 1280, 1920]

// ===== 2. Anything off the side of the screen ================================
// Runs in the page: the page is no wider than the window, and no shown
// element pokes past the right edge.
function drift() {
  const out = []
  if (document.documentElement.scrollWidth > innerWidth)
    out.push(
      `DRIFT: the page is ${document.documentElement.scrollWidth}px wide on a ${innerWidth}px screen`,
    )
  for (const el of document.querySelectorAll('main *, header *, nav *, [role="dialog"] *')) {
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) continue
    if (r.right > innerWidth + 0.5) {
      const what = (el.getAttribute('aria-label') || el.textContent || el.tagName)
        .trim()
        .slice(0, 30)
      out.push(`DRIFT: "${what}" ends ${Math.round(r.right - innerWidth)}px past the right edge`)
      break
    }
  }
  return out
}

// The things that must stay on one line: figures, names and numbers.
const VALUES =
  'dd, b, strong, [class*="amount"], [class*="Name"], [class*="name"], [class*="number"], [class*="Number"], [class*="figure"]'

// ===== 3. Walk them all ======================================================
const browser = await chromium.launch()
// Every screen twice: as it is, then with big money and long names
// (long.mjs), so a layout that only fits short values is caught (OPEN 60).
for (const screen of [...SCREENS, ...SCREENS.map((s) => ({ ...s, long: true }))]) {
  const label = `${screen.path}${screen.as ? ` (${screen.as})` : ''}${screen.long ? ' [long values]' : ''}`
  const seen = new Map()
  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: 900 } })
    await signedIn(context, site.base)
    const db = screen.restaurant ? newRestaurant() : newHotel()
    await context.route(`${SUPA}/**`, screen.long ? longValues(db.answer) : db.answer)
    const page = await context.newPage()
    await page.goto(site.base + screen.path)
    await page.getByText(screen.ready).first().waitFor()
    if (screen.press) {
      await page
        .getByRole('button', { name: new RegExp(`^${screen.press}\\b`) })
        .first()
        // Near the start of the row: its "…" end opens the cut words instead.
        .click({ position: { x: 12, y: 12 } })
      await page.locator('[role=dialog], [role=alertdialog]').first().waitFor()
    }
    // Let fades and slides finish before measuring.
    await page.waitForTimeout(400)
    // Nothing wraps (OPEN 60): no amount, and no name, number or figure.
    const body = page.locator('body')
    const split = [
      ...(await wrappedMoney(body)).map((m) => `WRAP: the amount ${m} takes 2 lines`),
      ...(await wrappedText(body, VALUES)).map((t) => `WRAP: "${t}" takes 2 lines`),
      ...(await page.evaluate(spilledText)).map((t) => `SPILL: "${t}" runs past its box`),
      ...(await page.evaluate(cutFaults)).map((t) => `CUT: ${t}`),
    ]
    for (const fault of [
      ...(await alignmentFaults(page)),
      ...(await page.evaluate(drift)),
      ...split,
    ]) {
      seen.set(fault, [...(seen.get(fault) ?? []), width])
    }
    await context.close()
  }
  if (seen.size === 0) check(true, `${label} lines up at ${WIDTHS.join(', ')}`)
  for (const [fault, where] of seen) check(false, `${label} at ${where.join(', ')}: ${fault}`)
}
// A cut name opens on a tap and folds on the next, and the tap does not
// open the guest it sits on (OPEN 64, Rhema's LogLine).
{
  const context = await browser.newContext({ viewport: { width: 320, height: 900 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, longValues(newHotel().answer))
  const page = await context.newPage()
  await page.goto(`${site.base}/in-house/`)
  const name = page.locator('main [data-cut]').first()
  await name.waitFor()
  const whole = () => name.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  check(!(await whole()), 'a long name is cut with "…" at 320')
  const box = await name.boundingBox()
  // A tap on the name itself still opens the guest, as before.
  await page.mouse.click(box.x + 8, box.y + box.height / 2)
  await page.locator('[role=dialog]').waitFor()
  check(true, 'a tap on the name, away from the "…", still opens the guest')
  await page.keyboard.press('Escape')
  await page.locator('[role=dialog]').waitFor({ state: 'detached' })
  // A tap on the "…" opens the whole name.
  await page.mouse.click(box.x + box.width - 6, box.y + box.height / 2)
  check(await whole(), 'a tap on the "…" shows the whole name')
  check((await page.locator('[role=dialog]').count()) === 0, 'that tap does not open the guest')
  await page.waitForTimeout(100)
  await name.click()
  check(!(await whole()), 'a second tap folds it back')
  await context.close()
}
await browser.close()
site.close()
finish('align')
