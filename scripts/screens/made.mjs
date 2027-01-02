// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * scripts/screens/made.mjs: is every staff screen made on purpose? It counts
 * the choices a screen makes: how many typefaces, sizes of words, colours of
 * words and shapes of corner. A calm screen repeats a few; a careless one
 * invents a new one each time. The limits, and what no count can see, are in
 * skill premium.
 *
 * Why: Anthony, 2026-12-30: "everything is about intentionality ... looks
 * like something they took time to do."
 *
 * Never: raise a limit to get green. Use a size or a colour the screen has.
 *
 * Usage: build web/, then node scripts/screens/made.mjs
 */
import { check, chromium, finish, serve, signedIn, SUPA } from './lib.mjs'
import { newHotel, newRestaurant } from './hotel.mjs'
import { SCREENS } from './list.mjs'

// Set on 2026-12-30 at the busiest screen we had (Home at 1280 for the first
// three). They only ever come down.
const LIMITS = { faces: 2, sizes: 12, inks: 13, corners: 4 }

// Runs in the page: what a person can see, inside the window that is open.
function choices() {
  const root = [...document.querySelectorAll('[role=dialog]')].at(-1) ?? document.body
  const faces = new Map()
  const sizes = new Map()
  const inks = new Map()
  const corners = new Map()
  const note = (map, key, what) => map.has(key) || map.set(key, what.trim().slice(0, 24))
  for (const el of root.querySelectorAll('*')) {
    const box = el.getBoundingClientRect()
    const css = getComputedStyle(el)
    if (box.width < 2 || box.height < 2 || css.visibility === 'hidden') continue
    // A sample of computer code is in computer letters, as it should be.
    if (el.closest('svg, pre, code')) continue
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.data.trim())
    if (own.length) {
      note(faces, css.fontFamily.split(',')[0], own[0].data)
      note(sizes, Math.round(parseFloat(css.fontSize)), own[0].data)
      note(inks, css.color, own[0].data)
    }
    // A pill or a circle is one shape, whatever its height.
    const round = parseFloat(css.borderTopLeftRadius)
    const seen = css.borderTopWidth !== '0px' || css.backgroundColor !== 'rgba(0, 0, 0, 0)'
    if (seen && round > 0 && round < box.height / 2 - 1)
      note(corners, Math.round(round), el.textContent || el.tagName)
  }
  const list = (map) => [...map].sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]))
  return { faces: list(faces), sizes: list(sizes), inks: list(inks), corners: list(corners) }
}

const said = (what, most, list) =>
  `${list.length} ${what}, ${most} at most: ${list.map(([k, w]) => `${k} "${w}"`).join(', ')}`

const site = serve()
const browser = await chromium.launch()
async function look(screen, width) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  await signedIn(context, site.base)
  const db = screen.restaurant ? newRestaurant() : newHotel()
  await context.route(`${SUPA}/**`, db.answer)
  const page = await context.newPage()
  await page.goto(site.base + screen.path)
  await page.getByText(screen.ready).first().waitFor()
  if (screen.press) {
    const button = page.getByRole('button', { name: new RegExp(`^${screen.press}\\b`) }).first()
    await button.click({ position: { x: 12, y: 12 } })
    await page
      .locator(screen.opens ?? '[role=dialog], [role=alertdialog]')
      .first()
      .waitFor()
  }
  await page.waitForTimeout(400)
  const found = await page.evaluate(choices)
  await context.close()
  const name = `${screen.path}${screen.as ? ` (${screen.as})` : ''} at ${width}`
  const over = Object.entries(LIMITS).filter(([what, most]) => found[what].length > most)
  // What a screen uses, to see where a limit can come down.
  if (process.env.COUNT) console.log(name, JSON.stringify(found))
  check(
    over.length === 0,
    over.length === 0
      ? `${name}: few choices, repeated`
      : `${name}: ${over.map(([what, most]) => said(what, most, found[what])).join('; ')}`,
  )
}
// Four at a time, so it takes a minute and not four.
const jobs = SCREENS.flatMap((screen) => [390, 1280].map((width) => [screen, width]))
await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await look(...job)
  }),
)
await browser.close()
finish('made on purpose')
