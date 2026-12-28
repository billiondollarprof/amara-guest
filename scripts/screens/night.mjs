// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/night.mjs: the night look (web/app/looks.css, web/lib/look/look.ts).
 *
 * What it checks:
 *   1. The switch in the menu turns it on and off, it survives a refresh and
 *      another screen, and the page never draws light first.
 *   2. No words on any staff screen in list.mjs are too faint, in either
 *      look, on a phone and a computer (words.mjs).
 *   3. The TV, the guest's phone and the landing page stay as they were, and
 *      a receipt on paper is dark words on white.
 *   4. Every name in looks.css that has a night value has a light one too.
 *
 * Usage: build web/ (as for the other screen checks), then
 *   node scripts/screens/night.mjs
 *
 * Never: point it at a real hotel.
 */
import { readFileSync } from 'node:fs'
import { check, chromium, finish, serve, signedIn, SUPA } from './lib.mjs'
import { newHotel, newRestaurant } from './hotel.mjs'
import { SCREENS } from './list.mjs'
import { faintWords, LOOK_KEY } from './words.mjs'

const site = serve()
const browser = await chromium.launch()

async function open({ look, width = 390, db = newHotel(), path = '/home/' }) {
  const context = await browser.newContext({ viewport: { width, height: 844 } })
  await signedIn(context, site.base)
  if (look)
    await context.addInitScript(([key, to]) => localStorage.setItem(key, to), [LOOK_KEY, look])
  await context.route(`${SUPA}/**`, db.answer)
  const page = await context.newPage()
  await page.goto(site.base + path)
  return page
}
const ground = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
const LIGHT = 'rgb(247, 243, 234)'

// ===== 1. The switch ========================================================
{
  const page = await open({})
  const night = page.getByRole('menuitemcheckbox', { name: 'Night look' })
  await page.getByRole('button', { name: 'Menu' }).click()
  check((await ground(page)) === LIGHT, 'a new device starts in the light look')
  check((await night.getAttribute('aria-checked')) === 'false', 'the switch starts off')
  await night.click()
  check((await ground(page)) !== LIGHT, 'the switch turns the night look on at once')
  check((await night.getAttribute('aria-checked')) === 'true', 'the switch shows it is on')
  // Before anything of ours has loaded, the page is already dark.
  await page.route('**/_next/**/*.js', (route) =>
    setTimeout(() => route.continue().catch(() => {}), 700),
  )
  await page.reload({ waitUntil: 'commit' })
  await page.waitForFunction(() => document.body && document.querySelector('[data-staff]'))
  check(
    (await page.evaluate(() => document.documentElement.dataset.look)) === 'dark',
    'after a refresh the page is dark before it draws',
  )
  await page.unroute('**/_next/**/*.js')
  await page.getByRole('link', { name: 'Rooms' }).first().click()
  await page.getByText('rooms in use').first().waitFor()
  check((await ground(page)) !== LIGHT, 'another screen keeps the night look')
  await page.getByRole('button', { name: 'Menu' }).click()
  check((await night.getAttribute('aria-checked')) === 'true', 'the menu there says it is on')
  await night.click()
  check((await ground(page)) === LIGHT, 'the switch turns it off again')
  await page.reload()
  await page.getByText('rooms in use').first().waitFor()
  check((await ground(page)) === LIGHT, 'and off is kept after a refresh')
  await page.context().close()
}

// ===== 2. No faint words, any screen, both looks ============================
const jobs = SCREENS.flatMap((screen) =>
  ['light', 'dark'].flatMap((look) => [390, 1280].map((width) => ({ screen, look, width }))),
)
async function walk() {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { screen, look, width } = job
    const label = `${screen.path}${screen.as ? ` (${screen.as})` : ''} ${look} at ${width}`
    const db = screen.restaurant ? newRestaurant() : newHotel()
    const page = await open({ look, width, db, path: screen.path })
    await page.getByText(screen.ready).first().waitFor()
    if (screen.press) {
      await page
        .getByRole('button', { name: new RegExp(`^${screen.press}\\b`) })
        .first()
        .click({ position: { x: 12, y: 12 } })
      await page
        .locator(screen.opens ?? '[role=dialog], [role=alertdialog]')
        .first()
        .waitFor()
    }
    await page.waitForTimeout(400)
    const faint = await page.evaluate(faintWords)
    check(faint.length === 0, `${label}: every word is clear${faint.map((f) => `\n    ${f}`)}`)
    await page.context().close()
  }
}
await Promise.all([walk(), walk(), walk(), walk()])

// ===== 3. What never goes dark ==============================================
for (const path of ['/', '/o/', '/tv/']) {
  const seen = []
  for (const look of ['light', 'dark']) {
    const page = await open({ look, path })
    await page.waitForTimeout(500)
    seen.push(
      await page.evaluate(() =>
        [document.body, document.querySelector('main') ?? document.body]
          .map((el) => `${getComputedStyle(el).backgroundColor} ${getComputedStyle(el).color}`)
          .join(),
      ),
    )
    await page.context().close()
  }
  check(seen[0] === seen[1], `${path} looks the same whichever look the staff chose`)
}
{
  const page = await open({ look: 'dark' })
  await page.getByText('guests arrived in the last 7 days').first().waitFor()
  await page.emulateMedia({ media: 'print' })
  check((await ground(page)) === LIGHT, 'on paper there is no night look')
  await page.context().close()
}

// ===== 4. Every name has both looks =========================================
{
  const css = readFileSync(new URL('../../web/app/looks.css', import.meta.url), 'utf8')
  const base = readFileSync(new URL('../../web/app/globals.css', import.meta.url), 'utf8')
  const [light, dark] = css.split('@media screen')
  const names = (text) => new Set([...text.matchAll(/^\s*(--[a-z0-9-]+):/gm)].map((m) => m[1]))
  const missing = [...names(light)].filter((n) => !names(dark).has(n))
  const extra = [...names(dark)].filter((n) => !names(light).has(n) && !names(base).has(n))
  check(missing.length === 0, `every colour has a night value ${missing}`)
  check(extra.length === 0, `every night value has a light one ${extra}`)
}

await browser.close()
site.close()
finish('night look')
