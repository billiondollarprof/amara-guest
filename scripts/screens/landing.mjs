// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/landing.mjs: use the landing page as a hotel owner would.
 *
 * Checks: the hotel's name typed once is on the TV, in the app, on the
 * restaurant's screen and in the form; each stay changes the welcome; every
 * ask goes to its own department; the menu opens beside the page, goes where it
 * says and closes; the visitor can check in, the doors open on their own name,
 * and it goes nowhere; the night scrolls through its three scenes; no button is shown twice on the first screen; the country opens on
 * the visitor's own and their choice is kept; the email is written right and a
 * missing name is asked for; the name goes nowhere on the network; nothing is
 * wider than the screen from 320 to 1920; the words are there with no scripts
 * and with reduced motion; the links in the bar all land.
 *
 * Usage: build web/, then: node scripts/screens/landing.mjs [folder]
 */
import { check, chromium, finish, json, serve, shotsFolder, wrongRows } from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve({ headers: true })
const browser = await chromium.launch()
const HOTEL = 'The Grand Palm'
const errors = []

async function open({ width = 390, height = 844, country = 'NG', ...more } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, ...more })
  const page = await context.newPage()
  page.asked = []
  page.on('pageerror', (e) => errors.push(e.message))
  // With the line cut on purpose, the browser's own note about it is expected.
  page.on('console', (m) => m.type() === 'error' && country !== 'down' && errors.push(m.text()))
  page.on('request', (r) => page.asked.push(r.url() + (r.postData() ?? '')))
  await page.route('**/api/country', (route) =>
    country === 'down' ? route.abort() : json(route, { country }),
  )
  await page.goto(`${site.base}/`)
  return page
}
const go = (page, id) =>
  page.evaluate((to) => document.getElementById(to).scrollIntoView({ behavior: 'instant' }), id)
const onScreen = (page, locator) =>
  locator.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return box.top < innerHeight * 0.7 && box.bottom > 60
  })

// ===== 1. The phone: the name, the stays, the asks ===========================
const page = await open()
const tv = page.locator('#top [class*="stage"]')
await page.getByRole('heading', { level: 1, name: 'The room knows their name.' }).waitFor()
check(
  (await page.getByRole('link', { name: /demo/i }).locator('visible=true').count()) === 1,
  'one demo button on the first screen',
)
check((await page.title()) === 'AmaraGuest', 'the tab says AmaraGuest')
await page.screenshot({ path: `${SHOTS}/landing1-first.png` })

// The film of the two guests plays, and nothing stands where they should be.
await page.waitForFunction(() => {
  const film = document.querySelector('#top canvas:not([hidden])[width="832"]')
  return film?.getBoundingClientRect().height > 100
})
check(true, 'the two guests are alive')
const acts = await page.evaluate(
  () => [...document.querySelectorAll('#top [class*="acts"]')][0].children.length,
)
check(acts === 2, 'two buttons under the words')

// They check in: no name asks for one, then the doors open on theirs.
await page.getByRole('button', { name: 'Check in as a guest' }).click()
const card = page.getByRole('dialog', { name: 'Who is checking in?' })
await card.getByRole('button', { name: 'Open my door' }).click()
await card.getByText('Type a name and the room will use it.').waitFor()
await card.getByRole('button', { name: 'Close' }).click()
check(!(await card.isVisible()), 'the card closes')
await page.getByRole('button', { name: 'Check in as a guest' }).click()
await card.getByLabel('Your name').fill('Oluwaseun Adebayo-Williamson')
const sound = card.getByRole('button', { name: 'Sound on' })
await sound.click()
check(await card.getByRole('button', { name: 'Sound off' }).isVisible(), 'the sound can be off')
await page.screenshot({ path: `${SHOTS}/landing1-card.png` })
await card.getByRole('button', { name: 'Open my door' }).click()
await page.getByRole('heading', { level: 1, name: 'The room knows your name.' }).waitFor()
await tv.getByText('Oluwaseun Adebayo-Williamson', { exact: true }).waitFor()
await page.waitForTimeout(3400)
const guestName = await page.evaluate(() => {
  const box = document.querySelector('#top [class*="guest"][style*="--who"]')
  const edge = document.querySelector('#top [class*="screen"]').getBoundingClientRect()
  const at = box.getBoundingClientRect()
  return at.left >= edge.left && at.right <= edge.right && at.height < edge.height * 0.45
})
check(guestName, 'a long guest name fits the TV')
const shut = await page.evaluate(() =>
  [...document.querySelectorAll('#top [class*="leaf"]')].map((el) => getComputedStyle(el).opacity),
)
check(
  shut.every((o) => o === '0'),
  `the doors are out of the way (${shut})`,
)
await page.screenshot({ path: `${SHOTS}/landing1-in.png` })

await page.getByRole('link', { name: 'Put your hotel on it' }).click()
const field = page.getByLabel('The name of your hotel')
await page.waitForTimeout(900)
check(await onScreen(page, field), 'the link leads to the box for the name')
await field.fill(HOTEL)
check((await tv.getByText(HOTEL, { exact: true }).count()) === 1, 'the name is on the TV')
await page.waitForTimeout(1500)
await page.screenshot({ path: `${SHOTS}/landing2-name.png` })
for (const [stay, line] of [
  ['Second stay', `It is lovely to see you again at ${HOTEL}.`],
  ['Third stay', `Thank you for your loyalty. ${HOTEL} is always glad to have you.`],
  ['First stay', `We are delighted to have you at ${HOTEL}.`],
]) {
  const button = page.getByRole('button', { name: stay })
  await button.click()
  await tv.getByText(line).waitFor()
  check((await button.getAttribute('aria-pressed')) === 'true', `${stay}: the TV says so`)
}
await page.getByRole('button', { name: 'Third stay' }).click()
await tv.getByText('You are now on our Gold List').waitFor()
check(true, 'the third stay joins the Gold List')
check((await page.locator('#system').getByText(HOTEL).count()) === 2, 'the name is in the app')
check(
  (await page.locator('[data-scene="1"]').getByText(HOTEL).count()) === 2,
  'and on the restaurant cards',
)
check((await page.getByLabel('Hotel or restaurant').inputValue()) === HOTEL, 'and in the form')

for (const [ask, to] of [
  ['Dinner in the room', 'Kitchen'],
  ['A whisky', 'Bar'],
  ['A taxi in 30 minutes', 'Front desk'],
  ['Two more towels', 'Housekeeping'],
]) {
  await page.getByRole('button', { name: ask }).click()
  await page.locator('#concierge').getByText(to, { exact: true }).waitFor()
  check(true, `${ask} goes to ${to}`)
}

// The longest name the box takes, on the fullest welcome: whole and one line.
await page.getByRole('button', { name: 'Third stay' }).click()
await field.fill('The Royal Continental Resort Residences')
await page.waitForTimeout(1500)
const long = await page.evaluate(() => {
  const box = document.querySelector('#top input')
  const tvBox = document.querySelector('#top [class*="screen"]')
  const parts = [...tvBox.querySelectorAll('span')].filter((el) => el.innerText)
  const at = parts.map((el) => el.getBoundingClientRect())
  const edge = tvBox.getBoundingClientRect()
  return {
    field: box.scrollWidth <= box.clientWidth + 1,
    low: at.every((r) => r.bottom <= edge.bottom + 1),
    inside: at.every((r) => r.left >= edge.left && r.right <= edge.right + 1),
    clear:
      at[0].bottom <= document.querySelector('#top [class*="hello"]').getBoundingClientRect().top,
  }
})
check(
  long.field && long.low && long.inside && long.clear,
  `a long name fits (${JSON.stringify(long)})`,
)
// On a phone the keyboard leaves about 470 pixels: TV and box both in them.
await page.evaluate(() => document.activeElement.blur())
await field.focus()
await page.waitForTimeout(1500)
// The scroll is a slow one, and slower on a busy computer: wait until it rests.
await page.evaluate(async () => {
  for (let last = -1; last !== scrollY; await new Promise((r) => setTimeout(r, 250))) last = scrollY
})
const typing = await page.evaluate(() => ({
  tv: document.querySelector('#top [class*="screen"]').getBoundingClientRect().top,
  box: document.querySelector('#top input').getBoundingClientRect().bottom,
}))
check(typing.tv > 50 && typing.box < 475, `typing, they see the TV (${JSON.stringify(typing)})`)
await field.fill(HOTEL)

// ===== 2. The menu ===========================================================
for (const [words, id] of [
  ['Concierge', 'concierge'],
  ['AI', 'ai'],
  ['Book a private demo', 'demo'],
]) {
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await page.getByRole('button', { name: 'Open the menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  if (id === 'concierge') {
    await page.waitForTimeout(900)
    await page.screenshot({ path: `${SHOTS}/landing3-menu.png` })
    const fits = await menu.evaluate((el) => el.scrollHeight <= el.clientHeight)
    check(fits, 'the menu fits the phone')
    const left = await menu.evaluate((el) => el.getBoundingClientRect().left)
    check(left > 50, `the page stays in sight beside it (${Math.round(left)})`)
  }
  await menu.getByRole('link', { name: words, exact: true }).click()
  await page.waitForTimeout(900)
  const top = await page.evaluate(
    (to) => document.getElementById(to).getBoundingClientRect().top,
    id,
  )
  check(!(await menu.isVisible()) && Math.abs(top) < 120, `menu, ${words}: closes and lands`)
}
await page.getByRole('button', { name: 'Open the menu' }).click()
await page.keyboard.press('Escape')
await page.waitForTimeout(700)
check(!(await page.getByRole('dialog').isVisible()), 'Escape closes the menu')

// ===== 3. The form ===========================================================
const country = page.getByLabel('Country')
check((await country.inputValue()) === 'NG', 'the country opens on Nigeria')
check((await country.locator('option').count()) === 246, 'every country is there to choose')
await page.evaluate(() => {
  window.sent = []
  // The browser hands a mailto to the phone's email app; here it is caught.
  window.navigation?.addEventListener('navigate', (e) => {
    if (!e.destination.url.startsWith('mailto:')) return
    window.sent.push(e.destination.url)
    e.preventDefault()
  })
})
const send = page.getByRole('button', { name: 'Ask for my demo' })
await send.click()
await page.getByText('Please fill in your name and the name of your place.').waitFor()
check((await page.evaluate(() => window.sent.length)) === 0, 'no name: nothing opens')
await page.locator('#demo').getByLabel('Your name').fill('Ngozi & Sons')
await country.selectOption('GB')
await page.getByRole('button', { name: 'Both' }).click()
await send.click()
await page.getByText('Your email is ready.').waitFor()
const mail = decodeURIComponent((await page.evaluate(() => window.sent[0])) ?? '')
check(
  mail.startsWith('mailto:hello@amaraguest.com?subject=A demo for The Grand Palm&body=') &&
    mail.includes('I would like to see AmaraGuest for The Grand Palm, United Kingdom.') &&
    mail.includes('It is a hotel with a restaurant.') &&
    mail.endsWith('Ngozi & Sons'),
  `the email is written (${mail.slice(0, 60)})`,
)
check(
  !page.asked.some((url) => /grand|palm|ngozi|oluwaseun|adebayo/i.test(decodeURIComponent(url))),
  'what they typed went nowhere on the network',
)
await page.screenshot({ path: `${SHOTS}/landing4-form.png` })

// ===== 4. Where the country is not known =====================================
for (const where of ['down', null]) {
  const other = await open({ country: where })
  await other.getByLabel('Country').locator('option').nth(5).waitFor({ state: 'attached' })
  check((await other.getByLabel('Country').inputValue()) === '', `country ${where}: they choose`)
  await other.context().close()
}

// ===== 5. A computer: the links, one demo link only when it is useful ========
const desk = await open({ width: 1440, height: 900 })
const bar = desk.getByRole('banner')
const ask = bar.getByText('Book a demo')
const pair = await desk.evaluate(() =>
  [...document.querySelectorAll('#top [class*="sell"] > [class*="acts"] > *')].map((el) => {
    const r = el.getBoundingClientRect()
    return [r.top + r.height / 2, r.height, r.width].map(Math.round).join()
  }),
)
check(pair.length === 2 && pair[0] === pair[1], `the two buttons are one pair (${pair})`)
const shown = () => ask.evaluate((el) => getComputedStyle(el).visibility === 'visible')
check(!(await shown()), 'the bar has no demo link while the first screen has the button')
for (const [words, id] of [
  ['Concierge', 'concierge'],
  ['The system', 'system'],
  ['Inventory', 'inventory'],
  ['Restaurants', 'restaurants'],
  ['AI', 'ai'],
]) {
  const link = bar.getByRole('link', { name: words, exact: true })
  await link.click()
  await desk.waitForTimeout(1100)
  check((await link.getAttribute('aria-current')) === 'location', `bar, ${words} is lit`)
  const top = await desk.evaluate(
    (to) => document.getElementById(to).getBoundingClientRect().top,
    id,
  )
  check(Math.abs(top) < 120, `bar, ${words} lands (${Math.round(top)})`)
}
await desk.waitForTimeout(700)
check(await shown(), 'further down, the demo link is in the bar')
await ask.click()
await desk.waitForTimeout(1500)
check(!(await shown()), 'and leaves again beside the form')
const signIn = bar.getByRole('link', { name: 'Sign in' })
check((await signIn.getAttribute('href')) === '/sign-in/', 'Sign in goes to the app')
await desk.screenshot({ path: `${SHOTS}/landing5-desk.png` })

// The night: each scene takes the screen in turn, and the bottle is counted.
const night = desk.locator('[data-live]')
await desk.waitForTimeout(1500) // the slow scroll to the form has ended
for (const [part, scene, words] of [
  [0.25, 0, 'Not accounted for'],
  [0.45, 1, 'On the menu tonight'],
  [0.56, 1, 'Whisky by the shot'],
  [0.68, 1, 'How was your dinner?'],
  [0.99, 2, 'Deluxe room, 3 nights'],
]) {
  await night.evaluate((el, at) => {
    const top = el.getBoundingClientRect().top + scrollY
    scrollTo({ top: top + (el.offsetHeight - innerHeight) * at, behavior: 'instant' })
  }, part)
  await desk.waitForTimeout(1200)
  const front = await desk.getByText(words).evaluate((el) => {
    const r = el.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + 20, r.top + r.height / 2)
    return [el.closest('[data-on]')?.dataset.scene, el.parentElement.contains(top)].join()
  })
  check(front === `${scene},true`, `the night, ${words} is in front (${front})`)
}

// ===== 6. Every width, the whole way down ====================================
for (const [width, height] of [
  [320, 568],
  [360, 640],
  [360, 740],
  [390, 844],
  [844, 390],
  [768, 1024],
  [1024, 768],
  [1280, 720],
  [1920, 1080],
]) {
  const wide = await open({ width, height })
  await wide.locator('input').first().fill('The Grand Palm Resort Abuja')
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
  check(sideways <= 0, `${width}: nothing wider than the screen`)
  const hidden = await wide.evaluate(() => {
    const words = [...document.querySelectorAll('main h2, main h3, main p, main dt')]
    return words.filter((el) => (!el.closest('[data-r]:not([data-in])') ? false : true)).length
  })
  check(hidden === 0, `${width}: every word has arrived (${hidden} still hidden)`)
  // The four asks are big tiles, two and two, as on the TV; the rest are rows.
  const rows = (await wrongRows(wide)).filter((fault) => !fault.includes('Two more towels'))
  check(rows.length === 0, `${width}: rows line up ${rows.slice(0, 2).join(' | ')}`)
  await wide.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await wide.waitForTimeout(1200)
  const clear = await wide.evaluate(() => {
    const box = (el) => el.getBoundingClientRect()
    const h1 = document.querySelector('h1')
    const tvBox = box(document.querySelector('#top [class*="screen"]'))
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
    `${width}: the first screen fits, words clear of the TV and the bar`,
  )
  await wide.screenshot({ path: `${SHOTS}/landing6-${width}.png` })
  await wide.context().close()
}

// ===== 7. No scripts, and no motion ==========================================
const plain = await open({ javaScriptEnabled: false })
check(
  (await plain
    .locator('[data-r]')
    .evaluateAll((els) => els.every((el) => getComputedStyle(el).opacity === '1'))) === true,
  'with no scripts every word is there',
)
await plain.waitForTimeout(4200)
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
finish('landing page')
