// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/landing-kinds.mjs: the landing page as a restaurant owner and as a
 * lounge owner would use it.
 *
 * Checks: each has its own address, title and words; the bar and the menu come
 * before the orders, and nothing on it speaks of rooms or stays; what they pick
 * on the key card changes the whole page behind the doors, and the address with
 * it; the screen never names the guest, a sold out dish leaves it, and the
 * thank you has a code that opens this page; every order goes to its own
 * place; the menu changes the page to another kind and keeps their name; the
 * form opens on what they run; every link in the bar lands.
 *
 * Usage: build web/, then: node scripts/screens/landing-kinds.mjs [folder]
 */
import { browser, errors, open, site } from './landing-open.mjs'
import { check, finish, shotsFolder } from './lib.mjs'

const SHOTS = shotsFolder()
const KINDS = [
  {
    pick: 'Restaurant',
    path: '/restaurants/',
    title: 'amaraGUEST for restaurants',
    h1: "Tonight's menu is served.",
    ready: 'Your table is ready',
    opens: 'Show me to my table',
    gone: 'Jollof rice',
    form: 'Restaurant',
    links: ['Inventory', 'Your menu', 'Orders', 'The system', 'AI'],
    asks: [
      ['Red wine, 2 glasses', 'Bar'],
      ['The bill, please', 'Till'],
      ['Something was not right', 'Manager'],
      ['Two grilled sea bass', 'Kitchen'],
    ],
  },
  {
    pick: 'Lounge',
    path: '/lounges/',
    title: 'amaraGUEST for lounges and bars',
    h1: 'The bar is open.',
    ready: 'Your night is ready',
    opens: 'Show me in',
    gone: 'Cognac by the bottle',
    form: 'Lounge or bar',
    links: ['Inventory', 'Your drinks', 'Orders', 'The system', 'AI'],
    asks: [
      ['Beef suya for four', 'Kitchen'],
      ['The bill, please', 'Till'],
      ['Something was not right', 'Manager'],
      ['A bottle of cognac', 'Bar'],
    ],
  },
]
// What only a hotel has. The foot and the form still name hotels.
const ROOMS =
  /\broom \d|your room|suite|first stay|second stay|front desk|housekeep|towels|check out/i
const words = (page) =>
  page.evaluate(() => {
    const main = document.querySelector('main').cloneNode(true)
    main.querySelectorAll('select, dialog').forEach((el) => el.remove())
    return main.textContent
  })
const order = (page) =>
  page.evaluate(() =>
    ['inventory', 'restaurants', 'concierge', 'system', 'ai', 'contact']
      .map((id) => [id, document.getElementById(id).getBoundingClientRect().top + scrollY])
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => id)
      .join(),
  )

// ===== 1. Straight to their own address ======================================
async function own(kind) {
  const page = await open({ path: kind.path })
  await page.getByRole('heading', { level: 1, name: kind.h1 }).waitFor()
  check((await page.title()) === kind.title, `${kind.pick}: the tab says ${kind.title}`)
  check(
    (await page.locator('#top [class*="typed"]').textContent()).endsWith(kind.ready),
    `${kind.pick}: the doors say ${kind.ready}`,
  )
  const hotel = (await words(page)).match(ROOMS)
  check(!hotel, `${kind.pick}: nothing about rooms (${hotel})`)
  const way = await order(page)
  check(
    way === 'inventory,restaurants,concierge,system,ai,contact',
    `${kind.pick}: the bar and the menu come first (${way})`,
  )
  const chosen = page.locator('#contact').getByLabel('What do you run?')
  check((await chosen.inputValue()) === kind.form, `${kind.pick}: the form opens on ${kind.form}`)
  for (const [ask, to] of kind.asks) {
    await page.getByRole('button', { name: ask }).click()
    await page.locator('#concierge').getByText(to, { exact: true }).waitFor()
    check(true, `${kind.pick}: ${ask} goes to ${to}`)
  }
  await page.context().close()
}

// ===== 2. From the hotel page, by the key card ================================
async function card(kind) {
  const page = await open()
  await page.waitForTimeout(5200)
  await page.getByRole('button', { name: 'Check in as a guest' }).click()
  const dialog = page.getByRole('dialog', { name: /^Who is/ })
  await dialog.getByRole('button', { name: kind.pick, exact: true }).click()
  await page.screenshot({ path: `${SHOTS}/kinds-card-${kind.pick}.png` })
  await dialog.getByLabel('Your name').fill('Ada Obi')
  await dialog.getByLabel(/^The name of your/).fill('The Velvet Room')
  check(new URL(page.url()).pathname === '/', 'nothing changes until they go in')
  await dialog.getByRole('button', { name: kind.opens }).click()
  await page.getByRole('heading', { level: 1, name: kind.h1 }).waitFor()
  check(new URL(page.url()).pathname === kind.path, `${kind.pick}: the address follows`)
  const tv = page.locator('#top [class*="stage"] [class*="board"]')
  await page.waitForTimeout(3800)
  check(!/ada/i.test(await tv.innerText()), 'the screen does not name the guest')
  check((await tv.getByText('The Velvet Room').count()) === 1, 'it has the name of their place')
  const hotel = (await words(page)).match(ROOMS)
  check(!hotel, `${kind.pick}: the whole page follows (${hotel})`)
  const dish = tv.locator('[class*="dish"]', { hasText: kind.gone })
  const tall = () => dish.evaluate((el) => el.getBoundingClientRect().height)
  check((await tall()) > 8, `${kind.gone} is on the screen`)
  const turn = (name) => page.locator('#welcome').getByRole('button', { name, exact: true })
  await page.getByRole('button', { name: /^Change the (menu|drinks)$/ }).click()
  await turn('Sold out').click()
  await page.waitForTimeout(2000)
  check((await tall()) < 1, `sold out, ${kind.gone} leaves it`)
  await turn('Thank you').click()
  const code = tv.locator('[data-qr]')
  await code.waitFor()
  check(
    (await code.getAttribute('data-qr')) === `https://amaraguest.com${kind.path}`,
    'the code on the thank you opens this page',
  )
  check(
    (await page.locator('#contact').getByLabel('The name of your place').inputValue()) ===
      'The Velvet Room',
    'their place is in the form',
  )
  // The menu turns the page into another kind, and their name stays.
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  await page.getByRole('button', { name: 'Open the menu' }).click()
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await menu.getByRole('button', { name: 'Hotel', exact: true }).click()
  await page.keyboard.press('Escape')
  await menu.waitFor({ state: 'hidden' })
  await page.getByRole('heading', { level: 1, name: 'The room knows your name.' }).waitFor()
  check(
    new URL(page.url()).pathname === '/' &&
      (await page
        .locator('#top [class*="screen"]')
        .getByText('The Velvet Room', { exact: true })
        .count()) === 1,
    'back to a hotel, with the same name',
  )
  const hidden = await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += innerHeight * 0.7) {
      scrollTo({ top: y, behavior: 'instant' })
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
      await new Promise((r) => setTimeout(r, 60))
    }
    return [...document.querySelectorAll('main [data-r]:not([data-in])')].map((el) => el.innerText)
  })
  check(hidden.length === 0, `after the changes every word still arrives (${hidden})`)
  await page.context().close()
}

// ===== 3. A computer: the links in the bar ===================================
async function desk(kind) {
  const page = await open({ width: 1440, height: 900, path: kind.path })
  const bar = page.getByRole('banner')
  const names = await bar.locator('nav').first().getByRole('link').allInnerTexts()
  check(names.join() === kind.links.join(), `${kind.pick}: the bar says ${names}`)
  for (const name of kind.links) {
    const link = bar.getByRole('link', { name, exact: true })
    await link.click()
    await page.waitForTimeout(1300)
    const id = await link.getAttribute('href')
    const top = await page.evaluate(
      (to) => document.querySelector(to).getBoundingClientRect().top,
      id,
    )
    check(
      Math.abs(top) < 120 && (await link.getAttribute('aria-current')) === 'location',
      `${kind.pick}: ${name} lands and is lit (${Math.round(top)})`,
    )
  }
  await page.context().close()
}

await Promise.all(KINDS.flatMap((kind) => [own(kind), card(kind), desk(kind)]))
check(errors.length === 0, `no errors (${errors.slice(0, 2).join(' | ')})`)

await browser.close()
site.close()
finish('landing page, each kind of place')
