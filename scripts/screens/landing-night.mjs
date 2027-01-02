// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/landing-night.mjs: the night on the landing page: the bar, the
 * restaurant's three cards, and the morning.
 *
 * Checks: each scene and each card takes the screen in turn, down and back up;
 * a finger flicked down the page rests on every one and never between two; the
 * cards turn by swipe, by dot and by tapping the one behind, and after the last
 * one the next scroll leaves the cards; on a phone the morning's words are not
 * over the picture and everything fits; no strip shows at the foot when the
 * phone's own bar goes away.
 *
 * Usage: build web/, then: node scripts/screens/landing-night.mjs [folder]
 */
import { browser, errors, go, open, site } from './landing-open.mjs'
import { check, finish, shotsFolder } from './lib.mjs'

const SHOTS = shotsFolder()
// Where the page rests, in hundredths of a screen (Night.tsx).
const RESTS = [60, 152, 237, 312, 440]
const TITLES = ['On the menu tonight', 'From the bar', 'How was your dinner?']

// The night stands still only once the scripts run.
const ready = async (options) => {
  const page = await open(options)
  await page.locator('[data-live]').waitFor({ state: 'attached' })
  return page
}
const where = (page) =>
  page.evaluate(() => {
    const night = document.querySelector('[data-live]')
    const run = night.offsetHeight - night.querySelector('[class*="stage"]').offsetHeight
    return Math.round((-night.getBoundingClientRect().top / run) * 440)
  })
const jump = (page, at) =>
  page.evaluate((to) => {
    const night = document.querySelector('[data-live]')
    const run = night.offsetHeight - night.querySelector('[class*="stage"]').offsetHeight
    scrollTo({
      top: night.getBoundingClientRect().top + scrollY + (run * to) / 440,
      behavior: 'instant',
    })
  }, at)
const front = (page) =>
  page.locator('[data-live] [class*="dots"] [aria-pressed="true"]').getAttribute('aria-label')
/** Is this card brought to the front? A busy computer may take a few seconds. */
const comes = async (page, title) => {
  for (let i = 0; i < 50 && (await front(page)) !== title; i++) await page.waitForTimeout(100)
  await rest(page)
  await page.waitForFunction(() =>
    document
      .querySelector('[data-live]')
      .getAnimations({ subtree: true })
      .every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity),
  )
  return (await front(page)) === title
}
const rest = async (page) => {
  for (let same = 0, last = -1; same < 4;) {
    await page.waitForTimeout(120)
    const y = await page.evaluate(() => scrollY)
    same = y === last ? same + 1 : 0
    last = y
  }
}

// ===== 1. A computer: every scene and card in turn, down and up ==============
async function turns() {
  const desk = await ready({ width: 1440, height: 900 })
  const steps = [
    [60, 0, 'Not accounted for'],
    [152, 1, TITLES[0]],
    [237, 1, TITLES[1]],
    [312, 1, TITLES[2]],
    [440, 2, 'Deluxe room, 3 nights'],
  ]
  for (const [at, scene, words] of [...steps, ...steps.slice(0, -1).reverse()]) {
    await jump(desk, at)
    await desk.waitForTimeout(900)
    const seen = await desk
      .locator('[data-live]')
      .getByText(words)
      .evaluate((el) => {
        const r = el.getBoundingClientRect()
        const top = document.elementFromPoint(r.left + 20, r.top + r.height / 2)
        return [el.closest('[data-on]')?.dataset.scene, el.parentElement.contains(top)].join()
      })
    check(seen === `${scene},true`, `at ${at}, ${words} is in front (${seen})`)
  }
  await jump(desk, RESTS[1])
  await desk.screenshot({ path: `${SHOTS}/night-desk.png` })
  // The dots, and the card behind.
  for (const title of [TITLES[2], TITLES[0]]) {
    await desk.getByRole('button', { name: title }).click()
    check(await comes(desk, title), `the dot brings ${title}`)
  }
  const behind = await desk
    .locator('[data-live] [class*="card"]')
    .filter({ hasText: TITLES[1] })
    .last()
    .boundingBox()
  await desk.mouse.click(behind.x + behind.width - 40, behind.y + behind.height / 2)
  check(await comes(desk, TITLES[1]), 'a click on the card behind brings it forward')
}

// ===== 2. A finger ===========================================================
const touch = (page, cdp) => async (x, y, dx, dy, steps, rate) => {
  const at = (i) => [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) })
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i) })
    await page.waitForTimeout(rate)
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await rest(page)
}
const finger = async () => {
  const page = await ready({ width: 390, height: 664, hasTouch: true, isMobile: true })
  return [page, touch(page, await page.context().newCDPSession(page))]
}
// Between two scenes, or two cards: a wipe or a turn that is not finished.
const HALF = [
  [82, 123],
  [187, 213],
  [262, 288],
  [337, 378],
]
const between = (at) => HALF.some(([from, to]) => at > from && at < to)

async function flicks() {
  const [page, drag] = await finger()
  const flick = (down) => drag(30, down ? 560 : 200, 0, down ? -330 : 330, 8, 12)
  await jump(page, 5)
  const way = { down: [], up: [] }
  for (const to of ['down', 'up'])
    for (
      let i = 0;
      i < 7 && (to === 'down' ? (way.down.at(-1) ?? 0) < 390 : (way.up.at(-1) ?? 99) > 70);
      i++
    ) {
      await flick(to === 'down')
      way[to].push(await where(page))
    }
  for (const to of ['down', 'up']) {
    check(!way[to].some(between), `a flick ${to} never rests between two scenes (${way[to]})`)
    const cards = RESTS.slice(1, 4).filter((at) => way[to].some((w) => Math.abs(w - at) < 4))
    check(cards.length === 3, `a flick ${to} rests on each card (${cards})`)
  }
}

async function swipes() {
  const [page, drag] = await finger()
  const swipe = (dx) => drag(dx < 0 ? 300 : 90, 480, dx, 0, 8, 16)
  await go(page, 'restaurants')
  await rest(page)
  const seen = [await front(page)]
  for (let i = 0; i < 2; i++) {
    await swipe(-150)
    seen.push(await front(page))
  }
  check(seen.join() === TITLES.join(), `a swipe left turns one card (${seen})`)
  await swipe(-150)
  check((await front(page)) === TITLES[2], 'a swipe past the last card stays on it')
  await drag(30, 560, 0, -330, 8, 12)
  check((await where(page)) > 378, `then one scroll leaves the cards (${await where(page)})`)
  await drag(30, 200, 0, 330, 8, 12)
  // The morning is whole a little way up too: a second flick leaves it.
  if ((await where(page)) > 378) await drag(30, 200, 0, 330, 8, 12)
  check((await where(page)) === 312, 'back up, the last card is there again')
  await swipe(150)
  await swipe(150)
  check((await front(page)) === TITLES[0], 'and a swipe right goes back to the first')
  await drag(30, 200, 0, 330, 8, 12)
  check((await where(page)) < 82, `then one scroll up is the bar (${await where(page)})`)
}

// ===== 3. Phones: everything fits, and no words over a face ==================
async function phones(width, height) {
  const page = await ready({ width, height, hasTouch: true, isMobile: true })
  const low = (select) =>
    page.evaluate(
      (to) =>
        Math.max(
          ...[...document.querySelectorAll(to)].map((el) => el.getBoundingClientRect().bottom),
        ),
      select,
    )
  const head = () =>
    page.evaluate(
      () => document.querySelector('[data-live] [class*="where"]').getBoundingClientRect().bottom,
    )
  const first = (scene) =>
    page.evaluate(
      (n) => document.querySelector(`[data-scene="${n}"] h2`).getBoundingClientRect().top,
      scene,
    )
  for (const [at, scene, last] of [
    [60, 0, '[data-scene="0"] dd'],
    [152, 1, '[data-live] [class*="dots"] button'],
    [440, 2, '[data-scene="2"] li'],
  ]) {
    await jump(page, at)
    await page.waitForTimeout(500)
    const [foot, top, bar] = [await low(last), await first(scene), await head()]
    check(
      foot <= height && top >= bar - 1,
      `${width}x${height}, scene ${scene + 1} fits (${Math.round(top - bar)}, ${Math.round(height - foot)})`,
    )
  }
  const over = await page.evaluate(() => {
    const scene = document.querySelector('[data-scene="2"]')
    const photo = scene.querySelector('[class*="photo"]').getBoundingClientRect()
    return scene.querySelector('h2').getBoundingClientRect().top - photo.bottom
  })
  check(
    over >= -24,
    `${width}x${height}, the morning's words are under the picture (${Math.round(over)})`,
  )
  await page.screenshot({ path: `${SHOTS}/night-morning-${width}.png` })
}

// ===== 4. The phone's own bar goes away: no strip at the foot ================
// svh is then 90 less than the screen in sight. The browser here has no such
// bar, so the styles are given the two sizes.
async function strip() {
  const page = await ready({ width: 390, height: 754 })
  await page.route('**/*.css', async (route) => {
    const answer = await route.fetch()
    const body = (await answer.text()).replace(/([\d.]+)svh/g, 'calc($1 * (1vh - .9px))')
    await route.fulfill({ response: answer, body })
  })
  await page.reload()
  await page.locator('[data-live]').waitFor({ state: 'attached' })
  for (const at of [60, 152, 440]) {
    await jump(page, at)
    await page.waitForTimeout(400)
    const foot = await page.evaluate(() => {
      const stage = document.querySelector('[data-live] [class*="stage"]').getBoundingClientRect()
      return stage.bottom - innerHeight
    })
    check(foot >= -1, `with the phone's bar gone, the scene at ${at} reaches the foot (${foot})`)
  }
}

await Promise.all([turns(), flicks(), swipes(), strip()])
await Promise.all([phones(320, 568), phones(360, 640), phones(390, 664), phones(390, 844)])
check(errors.length === 0, `no errors (${errors.slice(0, 2).join(' | ')})`)

await browser.close()
site.close()
finish('landing page, the night')
