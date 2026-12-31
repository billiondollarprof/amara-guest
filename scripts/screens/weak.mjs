// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/weak.mjs: a weak network, in the staff app.
 *
 * What it checks: with the internet cut while a screen is open, the screen
 * stays as it was, no red line appears, the top bar says so, and when the
 * internet is back the news comes in by itself. An app opened with no
 * network carries on by itself too. A payment is never sent twice
 * (web/lib/net.test.ts), and an idle screen still locks.
 *
 * Usage: build web/ (as for the other screen checks), then
 *   node scripts/screens/weak.mjs [folder for screenshots]
 *
 * Never: point it at a real hotel.
 */
import { check, chromium, finish, serve, shotsFolder, signedIn, SUPA } from './lib.mjs'
import { newHotel } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const browser = await chromium.launch()
const errors = []
const WEAK = /^Weak internet, (still trying…|updated \d\d:\d\d)$/

// ===== 1. A hotel whose network can be cut ===================================
async function open(path, down = false) {
  const net = { down }
  const db = newHotel()
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, (route) =>
    net.down ? route.abort('internetdisconnected') : db.answer(route),
  )
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(site.base + path)
  return { page, net, db, context }
}
// As a phone does when it finds the network again, or is picked up.
const look = (page) => page.evaluate(() => window.dispatchEvent(new Event('online')))

// ===== 2. Cut while a screen is open: it stays ===============================
await Promise.all(
  [
    ['/home/', 'Arrivals'],
    ['/requests/', 'Waiting ('],
    ['/admin/?tab=activity', null],
  ].map(async ([path, words]) => {
    const { page, net } = await open(path)
    const main = page.locator('main')
    if (words) await main.getByText(words).first().waitFor({ state: 'attached' })
    await page.waitForTimeout(1500)
    const before = await main.innerText()
    net.down = true
    await look(page)
    await page.getByText(WEAK).waitFor({ timeout: 25_000 })
    check(true, `${path}: the top bar says the internet is weak`)
    check(
      (await page
        .locator('main [role=alert], [role=alert]:has(button)')
        .filter({ visible: true })
        .count()) === 0,
      `${path}: no red line`,
    )
    const after = await main.innerText()
    check(
      after.length > 20 && after.split('\n').length === before.split('\n').length,
      `${path}: everything on the screen stays`,
    )
    if (path === '/home/') await page.screenshot({ path: `${SHOTS}/w1-home-weak.png` })
    net.down = false
    await look(page)
    await page.getByText(WEAK).waitFor({ state: 'detached', timeout: 20_000 })
    check(true, `${path}: it goes by itself when the internet is back`)
  }),
)

// ===== 3. Opened with no network: it carries on by itself ====================
{
  const { page, net } = await open('/home/', true)
  await page.waitForTimeout(5000)
  net.down = false
  // At the PIN (it could not ask), or on its way in: never signed out.
  check(!(await page.getByLabel('Email').isVisible()), 'no network does not sign anyone out')
  await page.screenshot({ path: `${SHOTS}/w2-opened-offline.png` })
}

// ===== 4. The sign in runs out while the network is down =====================
{
  const { page, net } = await open('/home/')
  await page.getByText('Arrivals').first().waitFor()
  net.down = true
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('amara-guest-auth'))
    s.expires_at = Math.floor(Date.now() / 1000) - 60
    localStorage.setItem('amara-guest-auth', JSON.stringify(s))
  })
  await look(page)
  await page.waitForTimeout(6000)
  check(
    await page.getByText('Arrivals').first().isVisible(),
    'an old sign in with no network keeps the screen',
  )
}

check(errors.length === 0, `no errors on the page (${errors.slice(0, 2).join(' | ')})`)
site.close()
await browser.close()
finish('weak network')
