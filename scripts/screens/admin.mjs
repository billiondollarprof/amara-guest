// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/admin.mjs: Admin (step 2 of docs/product/REVIEW-2026-12-23.md) on
 * the built app: every tab opens and stays after a refresh; an admin
 * switches their own job, gets that job's screens with Admin, and switches
 * back; nobody takes off their own admin access; the activity log says who
 * did what, for everybody or one person, a page at a time.
 *
 * Run it: node scripts/screens/admin.mjs [screenshots folder]
 * Never: a real person's name or email. Every one here is made up.
 */
import {
  SUPA,
  USER,
  check,
  chromium,
  finish,
  layoutWordFaults,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'
import { ago, db, supabase, ticks } from './team-db.mjs'

const SHOTS = shotsFolder()
const site = serve()
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const show = () => page.getByLabel('Show', { exact: true })
const team = () => page.locator('section[aria-labelledby="team-title"]')
const log = () => page.locator('section[aria-labelledby="activity-title"]')
const lines = () => log().getByRole('listitem')
const win = page.getByRole('dialog')
const me = () => team().getByRole('button', { name: /Amaka Nwosu/ })
const bar = async () =>
  (await page.locator('nav').filter({ visible: true }).getByRole('link').allInnerTexts()).map((t) =>
    t.trim(),
  )

// ===== 1. Every tab opens, and a refresh stays on it =========================
await page.goto(`${site.base}/admin/`)
await team().getByText('Ngozi Ade').waitFor()
for (const tab of await show().locator('option').allInnerTexts()) {
  await show().selectOption({ label: tab })
  const panel = page.getByRole('tabpanel', { name: tab })
  await panel.locator('section, h2, form').first().waitFor()
  const words = (await panel.innerText()).trim()
  check(words.length > 20 && !(await panel.getByRole('alert').count()), `${tab} opens`)
}
await show().selectOption({ label: 'Services' })
await page.waitForURL('**/admin/?tab=services')
await page.reload()
await show().waitFor()
check((await show().inputValue()) === 'services', 'a refresh stays on the same tab')

// ===== 2. My own job: the screens change, Admin stays, and back again ========
await show().selectOption({ label: 'Staff' })
await me().click()
await win.getByLabel('Role', { exact: true }).selectOption({ label: 'Kitchen' })
check(
  (await win.getByText('You get the kitchen screens and keep Admin.').isVisible()) &&
    (await win.getByLabel(/^Admin:/).isDisabled()) &&
    (await win.getByLabel(/^Admin:/).isChecked()),
  'switching job says Admin stays, and my own admin tick is locked on',
)
check(
  !(await win.getByRole('button', { name: 'Take off the team' }).count()),
  'nobody is offered to take themselves off',
)
check(
  await win.getByText('4 of 4 on').isVisible(),
  'admin access brings the other three with it, so all 4 show on',
)
await shot('a1-switch-390')
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Amaka Nwosu is kitchen, admin access.').waitFor()
const kitchen = await bar()
check(
  kitchen.includes('Admin') && kitchen.includes('Requests') && !kitchen.includes('Check-Ins'),
  `the bar is the kitchen's, with Admin (${kitchen.join(', ')})`,
)
await page.reload()
await me().click()
check(
  (await win.getByLabel('Role', { exact: true }).locator('option').allInnerTexts()).includes(
    'Admin',
  ),
  'after a refresh Admin is still offered, to switch back',
)
await win.getByLabel('Role', { exact: true }).selectOption({ label: 'Admin' })
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Amaka Nwosu is admin.').waitFor()
check(
  db.team[0].role === 'admin' && (await bar()).includes('Check-Ins'),
  'switched back: admin, with the admin screens',
)

// A manager may too, but is never offered Admin.
db.team[0] = { ...db.team[0], role: 'manager', home_role: null }
db.me = { ...db.me, role: 'manager', home_role: null }
await page.reload()
await me().click()
const forManager = await win.getByLabel('Role', { exact: true }).locator('option').allInnerTexts()
check(
  forManager.includes('Manager') && forManager.includes('Bar') && !forManager.includes('Admin'),
  `a manager opens their own row, without Admin on the list (${forManager.join(', ')})`,
)
await win.getByLabel('Role', { exact: true }).selectOption({ label: 'Bar' })
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Amaka Nwosu is bar, admin access.').waitFor()
await me().click()
await win.getByLabel('Role', { exact: true }).selectOption({ label: 'Manager' })
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Amaka Nwosu is manager.').waitFor()
check(db.team[0].home_role === null, 'a manager switched to bar and back')
db.team[0] = { ...db.team[0], role: 'admin' }
db.me = { ...db.me, role: 'admin' }

// The database's refusal, in words, if a screen ever asks for it.
db.team[0] = { ...db.team[0], role: 'front_desk', home_role: 'admin' }
db.me = { ...db.me, role: 'front_desk', home_role: 'admin', ...ticks('front_desk') }
db.me.admin_access = true
await page.reload()
await me().click()
check(
  await win.getByText('Only another admin can take this off.').isVisible(),
  'my own admin tick says only another admin can take it off',
)
await win.getByRole('button', { name: 'Close' }).click()
db.team[0] = { ...db.team[0], role: 'admin', home_role: null, ...ticks('admin') }
db.me = { role: 'admin', home_role: null, ...ticks('admin') }

// ===== 3. Another admin takes admin access off, and the log says who =========
await page.reload()
await team()
  .getByRole('button', { name: /Ngozi Ade/ })
  .click()
await win.getByLabel('Role', { exact: true }).selectOption({ label: 'Front desk' })
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Ngozi Ade is front desk.').waitFor()
await show().selectOption({ label: 'Activity' })
await log().getByText('Took admin off Ngozi Ade').waitFor()
check(
  (await lines().first().innerText()).includes('Amaka Nwosu') &&
    (await log().getByText('Moved Ngozi Ade to front desk').isVisible()),
  'the log says who took admin access off whom, and the new job',
)
check(
  await log().getByText('Switched to kitchen').isVisible(),
  'my own switch is in the log, in words',
)
check(await log().getByRole('heading', { name: 'Today' }).isVisible(), 'the lines are under Today')

// ===== 4. A long log: one person, days, Show earlier, and it grows by itself =
const old = (n) => ({
  id: -n,
  at: ago(n < 30 ? 1 : 3),
  actor_id: n % 2 ? 'u-desk' : null,
  actor: n % 2 ? 'desk@palm.test' : null,
  action: n % 2 ? 'payment_recorded' : 'concierge_asked',
  detail: null,
  room: n % 7 ? '12' : 'Presidential Suite',
  about: null,
  own: false,
  amount_minor: n % 2 ? 1250000 : null,
})
db.log.push(...Array.from({ length: 70 }, (_, n) => old(n + 1)))
await page.reload()
await lines().nth(49).waitFor()
check((await lines().count()) === 50, 'the log opens with 50 lines')
check(await log().getByRole('heading', { name: 'Yesterday' }).isVisible(), 'and Yesterday')
check(
  (await lines().filter({ hasText: 'Asked the Concierge, Room 12' }).first().innerText()).includes(
    'A guest',
  ),
  'what came from a TV says A guest, and the room',
)
check(
  (await lines().first().innerText()).length > 0 &&
    (await log().getByText('Took a payment of ₦12,500, Room 12').count()) > 0,
  'a payment says how much and which room',
)
await shot('a2-activity-390')
await log().getByRole('button', { name: 'Show earlier' }).click()
await lines().nth(60).waitFor()
check(
  (await lines().count()) === db.log.length &&
    !(await log().getByRole('button', { name: 'Show earlier' }).count()),
  'Show earlier brings the rest, then goes',
)
await log().getByLabel('Whose activity').selectOption({ label: 'desk@palm.test' })
await lines().filter({ hasText: 'Took a payment' }).first().waitFor()
check(
  (await lines().count()) === 35 && !(await log().getByText('A guest').count()),
  'one person: only what they did',
)

// From a person's window.
await show().selectOption({ label: 'Staff' })
await me().click()
await win.getByRole('link', { name: 'See what you did' }).click()
await lines().first().waitFor()
check(
  (await log().getByLabel('Whose activity').inputValue()) === USER.id &&
    (await log()
      .getByText(/^Took a payment/)
      .count()) === 0,
  'See what you did opens the log on that person',
)
db.log = []
await page.reload()
check(
  await log()
    .getByText('Nothing yet.')
    .waitFor()
    .then(() => true),
  'an empty log says so',
)

// ===== 5. A supervisor reads it on Team; front desk does not =================
db.log = Array.from({ length: 6 }, (_, n) => old(n + 1))
db.me = { role: 'supervisor', ...ticks('supervisor') }
await page.goto(`${site.base}/team/`)
await lines().nth(5).waitFor()
check(!(await show().count()), 'a supervisor reads the log under the team, with no Admin')
db.me = { role: 'front_desk', ...ticks('front_desk') }
await page.goto(`${site.base}/admin/?tab=activity`)
await page.waitForURL('**/home/')
check(true, 'front desk who types the Admin address goes Home')

// ===== 6. Widths =============================================================
db.me = { role: 'admin', ...ticks('admin') }
for (const width of [320, 768, 1160, 1280]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/admin/?tab=activity`)
  await lines().nth(5).waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  const faults = await layoutWordFaults(page)
  check(faults.length === 0, `nothing wraps or spills at ${width} (${faults.join(' | ')})`)
  const tabs = await page.getByRole('tab').filter({ visible: true }).count()
  check(
    width < 1160 ? tabs === 0 && (await show().isVisible()) : tabs === 9,
    `${width}: ${tabs ? 'a row of tabs' : 'one drop down'}`,
  )
  await shot(`a3-activity-${width}`)
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('admin')
