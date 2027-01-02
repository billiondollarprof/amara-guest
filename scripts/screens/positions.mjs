// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/positions.mjs: a manager's title and a supervisor's areas
 * (OPEN.md 48, no owner job), on Team in a real browser, with the
 * stand-in Supabase in team-db.mjs.
 *
 * Checks: a manager's titles are one tap, Other is typed, a one letter
 * title is refused, and the title is sent and shown; a supervisor starts
 * as Whole hotel, Kitchen then Bar replaces it, the ticks follow the
 * areas, the last area stays, and the areas are sent and shown; a
 * person's window keeps the title and saves a new one, and drops it when
 * the job changes; the owner job is never offered; a fourth manager is
 * refused in plain words; a 320 phone fits the form.
 *
 * The names and emails are made up. Never a real person here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/positions.mjs [folder for screenshots]
 */
import { SUPA, USER, check, chromium, finish, serve, shotsFolder, signedIn } from './lib.mjs'
import { db, supabase, ticks } from './team-db.mjs'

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
const form = () => page.locator('section[aria-labelledby="invite-title"]')
const list = () => page.locator('section[aria-labelledby="invitations-title"]')
const team = () => page.locator('section[aria-labelledby="team-title"]')
const win = page.getByRole('dialog')
const sent = (name) => db.calls.filter((c) => c.path.endsWith(name)).at(-1)?.body
const count = (name) => db.calls.filter((c) => c.path.endsWith(name)).length
const ticked = async (where) => {
  const out = []
  const list = where.locator('details').filter({ hasText: 'Access' })
  for (let n = 0; n < 5; n++)
    out.push(await list.locator('input[type=checkbox]').nth(n).isChecked())
  return out.join(',')
}
const role = (where) => where.getByLabel('Role', { exact: true })
const pick = (name, where = form()) => role(where).selectOption({ label: name })
const titles = (where) => where.getByLabel('Title', { exact: true })
// The Supervises list folds; open it once, then tap its ticks.
const supervises = (where) => where.locator('details').filter({ hasText: 'Supervises' })
const area = (name, where = form()) => supervises(where).getByLabel(name, { exact: true })
const pressed = (name, where) => area(name, where).isChecked()
const fill = async (name, email) => {
  await form().getByLabel('Full name').fill(name)
  await form().getByLabel('Email').fill(email)
}
const send = () => form().getByRole('button', { name: 'Send invitation' }).click()
const fresh = async (tab = 'invite') => {
  await page.goto(`${site.base}/admin/?tab=${tab}`)
  await page.getByText('Ngozi Ade').or(form()).first().waitFor()
}

const said = (words) =>
  page
    .getByRole('alert')
    .filter({ hasText: words })
    .waitFor({ timeout: 5000 })
    .then(() => true)
    .catch(() => false)

// ===== 1. There is no owner job: it is never offered ========================
await fresh()
check(
  !(await role(form()).locator('option').allInnerTexts()).includes('Owner'),
  'the owner job is not offered',
)

// ===== 2. A manager's title ==================================================
await fill('Nnamdi Test', 'night@palm.test')
await pick('Manager')
const offered = await titles(form()).locator('option').allInnerTexts()
check(
  offered.join('|') ===
    'Manager, no title|General Manager|Assistant Manager|Front Office Manager|Night Manager|Other',
  `a manager's titles are one drop down, with Other (${offered.join(', ')})`,
)
await titles(form()).selectOption({ label: 'Other' })
await form().getByLabel('The title').fill('D')
await send()
check(
  (await form().getByRole('alert').innerText()) === 'Please type the title, or pick one.',
  'a one letter title is refused',
)
check(count('team_invite_position') === 0, 'nothing is sent for it')
await titles(form()).selectOption({ label: 'Night Manager' })
check(!(await form().getByRole('alert').count()), 'picking a title clears the warning')
check(!(await form().getByLabel('The title').count()), 'picking a title from the list shuts Other')
await shot('p1-manager-title')
await send()
await page.getByText('night@palm.test is invited.').waitFor()
check(
  sent('team_invite_position')?.p_title === 'Night Manager' &&
    sent('team_invite_position')?.p_role === 'manager',
  'the title is sent with the manager',
)
const row = (name) => list().getByRole('listitem').filter({ hasText: name })
check(
  await row('Nnamdi Test').getByText('night@palm.test · Night Manager').isVisible(),
  'Invitations shows the title',
)

// ===== 3. A supervisor's areas ===============================================
await fill('Sade Test', 'sade@palm.test')
await pick('Supervisor')
await supervises(form()).locator('summary').click()
check(await pressed('Whole hotel'), 'a supervisor starts as Whole hotel')
check(
  (await ticked(form())) === 'false,true,true,false,false',
  'Whole hotel sees everything, as before',
)
await area('Kitchen').click()
check(!(await pressed('Whole hotel')) && (await pressed('Kitchen')), 'Kitchen replaces Whole hotel')
await area('Bar').click()
check((await ticked(form())) === 'false,false,false,false,false', 'Kitchen and Bar see no guests')
await area('Bar').click()
await area('Kitchen').click()
check(await pressed('Kitchen'), 'the last area stays')
await area('Bar').click()
await area('Front desk').click()
check((await ticked(form())) === 'false,true,false,true,false', 'Front desk adds the guests')
await area('Front desk').click()
await shot('p2-supervisor-areas')
await send()
await page.getByText('sade@palm.test is invited.').waitFor()
check(
  JSON.stringify(sent('team_invite_position')?.p_areas) === '["kitchen","bar"]' &&
    sent('team_invite_position')?.p_title === null,
  `the areas are sent, and no title (${JSON.stringify(sent('team_invite_position')?.p_areas)})`,
)
check(
  await row('Sade Test').getByText('Supervisor, Kitchen and Bar').isVisible(),
  'Invitations shows the areas',
)
await form().getByLabel('Full name').fill('Tobi Test')
await form().getByLabel('Email').fill('tobi@palm.test')
await pick('Bar')
check(!(await area('Kitchen').count()), 'another job shows no areas')

// ===== 4. A person's window: the title kept, changed, then dropped ==========
db.team[1].title = 'General Manager'
await fresh('staff')
check(
  await team().getByText('manager@palm.test · General Manager').isVisible(),
  'Staff shows the manager by title',
)
await team()
  .getByRole('button', { name: /Ngozi Ade/ })
  .click()
check(
  (await titles(win).inputValue()) === 'General Manager',
  "the window opens on the manager's title",
)
await titles(win).selectOption({ label: 'Assistant Manager' })
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Ngozi Ade is Assistant Manager.').waitFor()
check(db.team[1].title === 'Assistant Manager', 'a new title is saved')
await team()
  .getByRole('button', { name: /Ngozi Ade/ })
  .click()
await pick('Supervisor', win)
check(await pressed('Whole hotel', win), 'made supervisor, the window offers the areas')
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Ngozi Ade is supervisor, whole hotel.').waitFor()
check(
  sent('team_update_position')?.p_title === null &&
    JSON.stringify(sent('team_update_position')?.p_areas) === '["whole"]',
  'changing the job drops the title and sends the areas',
)
db.team[1] = { ...db.team[1], role: 'manager', ...ticks('manager'), title: null, areas: [] }

// ===== 5. Up to 3 managers: the fourth is refused, in words =================
await fresh()
db.refuseManagers = true
await pick('Manager')
await fill('Fourth Manager', 'fourth@palm.test')
await send()
check(await said('A venue has up to 3 managers.'), 'a fourth manager is refused in plain words')
db.refuseManagers = false

// ===== 6. A 320 phone ========================================================
await page.setViewportSize({ width: 320, height: 700 })
await pick('Supervisor')
await supervises(form()).locator('summary').click()
const wide = await page.evaluate(() => document.documentElement.scrollWidth)
check(wide <= 320, `no sideways scroll at 320 with the areas open (${wide})`)
await shot('p4-areas-320')
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

await browser.close()
site.close()
finish('positions')
