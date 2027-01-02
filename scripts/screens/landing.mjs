// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/landing.mjs: use the landing page as a hotel owner would.
 *
 * Checks: the welcome is typed on the doors, then they open; the check in asks
 * for the name and the hotel once, and both are on the TV, in the app, on the
 * restaurant's cards and in the form; each stay changes the welcome; every ask
 * goes to its own department; the menu opens beside the page, goes where it
 * says and closes; no button is shown twice on the first screen; the ways to
 * reach us work; the country opens on the visitor's own; the message is written
 * right and a missing name is asked for; what they type goes nowhere on the
 * network; the links in the bar all land; the name is amaraGUEST everywhere.
 *
 * The night and its cards: landing-night.mjs. Every width, no scripts and less
 * motion: landing-wide.mjs.
 *
 * Usage: build web/, then: node scripts/screens/landing.mjs [folder]
 */
import { browser, errors, onScreen, open, site } from './landing-open.mjs'
import { check, finish, shotsFolder } from './lib.mjs'

const SHOTS = shotsFolder()
const HOTEL = 'The Grand Palm'

// ===== 1. The phone: the name, the stays, the asks ===========================
const page = await open()
const tv = page.locator('#top [class*="stage"]')
// The welcome is typed on the shut doors, whole for about a second, then gone.
const typed = page.locator('#top [class*="typed"]')
const typedNow = () =>
  typed.evaluate((el) => {
    const all = [...el.querySelectorAll('i')]
    return {
      words: el.textContent,
      whole: all.every((i) => getComputedStyle(i).opacity === '1'),
      shown: +getComputedStyle(el).opacity,
    }
  })
const since = Date.now()
let whole = 0
let gone = 0
while (!gone && Date.now() - since < 9000) {
  const at = await typedNow()
  if (at.whole && at.shown === 1) whole ||= Date.now()
  if (whole && at.shown === 0) gone = Date.now()
  await page.waitForTimeout(40)
}
check(
  (await typedNow()).words === 'Welcome to amaraGUESTYour suite is ready' && gone - whole >= 700,
  `the welcome is typed and can be read (${gone - whole} ms whole)`,
)
await page.getByRole('heading', { level: 1, name: 'The room knows their name.' }).waitFor()
check(
  (await page.getByRole('link', { name: 'Contact us' }).locator('visible=true').count()) === 1,
  'one contact button on the first screen',
)
check((await page.title()) === 'amaraGUEST', 'the tab says amaraGUEST')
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
await card.getByLabel('Your hotel').fill(HOTEL)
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

check((await tv.getByText(HOTEL, { exact: true }).count()) === 1, 'the hotel is on the TV too')
// The hotel was asked once: below, they see it and can change it, nothing more.
await page.getByRole('link', { name: 'See their next stay' }).click()
const field = page.getByLabel('The name of your hotel')
await page.waitForTimeout(900)
check((await field.count()) === 0, 'the hotel is not asked for again')
const change = page.getByRole('button', { name: 'Change' })
check(await onScreen(page, change), 'the link leads to their hotel and the stays')
await change.click()
await field.waitFor()
check((await field.inputValue()) === HOTEL, 'it can be changed')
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
  ['Contact us', 'contact'],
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

// ===== 3. The ways to reach us, and the form =================================
const mailUs = page.locator('#contact').getByRole('link', { name: 'Email us' })
check(
  (await mailUs.getAttribute('href')).startsWith('mailto:hello@amaraguest.com?'),
  'Email us opens an email to us',
)
// A number is shown only when there is one (contact.ts), and never a dead link.
const ways = await page
  .locator('#contact ul a')
  .evaluateAll((links) => links.map((a) => a.getAttribute('href')))
check(
  ways.every((to) => /^(mailto:hello@|tel:\+\d{9,}|https:\/\/wa\.me\/\d{9,}\?)/.test(to)),
  `every way to reach us leads somewhere (${ways.length})`,
)
check(
  (await page.locator('#contact').getByLabel('Your name').inputValue()) ===
    'Oluwaseun Adebayo-Williamson',
  'the name from the card is already in the form',
)
await page.locator('#contact').getByLabel('Your name').fill('')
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
const send = page.getByRole('button', { name: 'Book my session' })
await send.click()
await page.getByText('Please fill in your name and the name of your place.').waitFor()
check((await page.evaluate(() => window.sent.length)) === 0, 'no name: nothing opens')
await page.locator('#contact').getByLabel('Your name').fill('Ngozi & Sons')
await country.selectOption('GB')
await page.getByRole('button', { name: 'Both' }).click()
await send.click()
await page.getByText('Your message is ready.').waitFor()
const mail = decodeURIComponent((await page.evaluate(() => window.sent[0])) ?? '')
check(
  mail.startsWith('mailto:hello@amaraguest.com?subject=A session for The Grand Palm&body=') &&
    mail.includes(
      'I would like to book a session about amaraGUEST for The Grand Palm, United Kingdom.',
    ) &&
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

// ===== 5. A computer: the links, one contact link only when it is useful =====
const desk = await open({ width: 1440, height: 900 })
const bar = desk.getByRole('banner')
const ask = bar.locator('a[class*="askLink"]')
const pair = await desk.evaluate(() =>
  [...document.querySelectorAll('#top [class*="sell"] > [class*="acts"] > *')].map((el) => {
    const r = el.getBoundingClientRect()
    return [r.top + r.height / 2, r.height, r.width].map(Math.round).join()
  }),
)
check(pair.length === 2 && pair[0] === pair[1], `the two buttons are one pair (${pair})`)
const shown = () => ask.evaluate((el) => getComputedStyle(el).visibility === 'visible')
check(!(await shown()), 'the bar has no contact link while the first screen has the button')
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
check(await shown(), 'further down, the contact link is in the bar')
await ask.click()
await desk.waitForTimeout(1500)
check(!(await shown()), 'and leaves again beside the form')
const signIn = bar.getByRole('link', { name: 'Sign in' })
check((await signIn.getAttribute('href')) === '/sign-in/', 'Sign in goes to the app')
await desk.screenshot({ path: `${SHOTS}/landing5-desk.png` })

const old = await desk.evaluate(() =>
  (document.documentElement.outerHTML.match(/Amara ?Guest(?!TV)/g) ?? []).join(),
)
check(old === '', `the name is amaraGUEST everywhere (${old})`)
check(errors.length === 0, `no errors (${errors.slice(0, 2).join(' | ')})`)

await browser.close()
site.close()
finish('landing page')
