// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/positions.mjs: a manager's title, a supervisor's areas, and the
 * owner invite (OPEN.md 46 and 48), on Team in a real browser, with the
 * stand-in Supabase in team-db.mjs.
 *
 * Checks: a manager's titles are one tap, Other is typed, a one letter
 * title is refused, and the title is sent and shown; a supervisor starts
 * as Whole hotel, Kitchen then Bar replaces it, the ticks follow the
 * areas, the last area stays, and the areas are sent and shown; a
 * person's window keeps the title and saves a new one, and drops it when
 * the job changes; with an owner on the team nobody is offered the owner;
 * an admin of a venue with no owner invites one in two taps, the owner's
 * ticks are fixed, the offer goes while the invite waits, and the admin
 * may cancel it; a 320 phone fits the form.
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
  for (let n = 0; n < 4; n++) out.push(await where.getByRole('checkbox').nth(n).isChecked())
  return out.join(',')
}
const job = (name) => form().getByRole('radio', { name, exact: true })
const area = (name) => form().getByRole('button', { name, exact: true })
const pressed = async (name) => (await area(name).getAttribute('aria-pressed')) === 'true'
const fill = async (name, email) => {
  await form().getByLabel('Full name').fill(name)
  await form().getByLabel('Email').fill(email)
}
const send = () => form().getByRole('button', { name: 'Send invitation' }).click()
const fresh = async (hash = '#invite') => {
  await page.goto(`${site.base}/home/`)
  await page.goto(`${site.base}/team/${hash}`)
  await page.getByText('Ngozi Ade').or(form()).first().waitFor()
}

// ===== 1. With an owner on the team, nobody is offered the owner ============
await fresh()
check(
  !(await form().getByText('Nobody is the owner on the team yet').count()) &&
    !(await job('Owner').count()),
  'with an owner on the team, the owner is not offered',
)

// ===== 2. A manager's title ==================================================
await fill('Nnamdi Test', 'night@palm.test')
await job('Manager').click()
const titles = await form()
  .getByRole('radiogroup', { name: /title/ })
  .getByRole('radio')
  .allInnerTexts()
check(
  titles.join('|') === 'General Manager|Assistant Manager|Front Office Manager|Night Manager|Other',
  `a manager's titles are one tap each, with Other (${titles.join(', ')})`,
)
await form()
  .getByRole('radiogroup', { name: /title/ })
  .getByRole('radio', { name: 'Other' })
  .click()
await form().getByLabel('The title').fill('D')
await send()
check(
  (await form().getByRole('alert').innerText()) === 'Please type the title, or pick one.',
  'a one letter title is refused',
)
check(count('team_invite_position') === 0, 'nothing is sent for it')
await form().getByRole('radio', { name: 'Night Manager' }).click()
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
await job('Supervisor').click()
check(await pressed('Whole hotel'), 'a supervisor starts as Whole hotel')
check((await ticked(form())) === 'false,true,true,false', 'Whole hotel sees everything, as before')
await area('Kitchen').click()
check(!(await pressed('Whole hotel')) && (await pressed('Kitchen')), 'Kitchen replaces Whole hotel')
await area('Bar').click()
check((await ticked(form())) === 'false,false,false,false', 'Kitchen and Bar see no guests')
await area('Bar').click()
await area('Kitchen').click()
check(await pressed('Kitchen'), 'the last area stays')
await area('Bar').click()
await area('Front desk').click()
check((await ticked(form())) === 'false,true,false,false', 'Front desk adds the guests')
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
await job('Bar').click()
check(!(await area('Kitchen').count()), 'another job shows no areas')

// ===== 4. A person's window: the title kept, changed, then dropped ==========
db.team[1].title = 'General Manager'
await fresh('')
check(
  await team().getByText('manager@palm.test · General Manager').isVisible(),
  'Staff shows the manager by title',
)
await team()
  .getByRole('button', { name: /Ngozi Ade/ })
  .click()
check(
  (await win.getByRole('radio', { name: 'General Manager' }).getAttribute('aria-checked')) ===
    'true',
  "the window opens on the manager's title",
)
await win.getByRole('radio', { name: 'Assistant Manager' }).click()
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Ngozi Ade is Assistant Manager.').waitFor()
check(db.team[1].title === 'Assistant Manager', 'a new title is saved')
await team()
  .getByRole('button', { name: /Ngozi Ade/ })
  .click()
await win.getByRole('radio', { name: 'Supervisor', exact: true }).click()
check(
  (await win.getByRole('button', { name: 'Whole hotel' }).getAttribute('aria-pressed')) === 'true',
  'made supervisor, the window offers the areas',
)
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Ngozi Ade is supervisor, whole hotel.').waitFor()
check(
  sent('team_update_position')?.p_title === null &&
    JSON.stringify(sent('team_update_position')?.p_areas) === '["whole"]',
  'changing the job drops the title and sends the areas',
)
db.team[1] = { ...db.team[1], role: 'manager', ...ticks('manager'), title: null, areas: [] }

// ===== 5. No owner: the admin invites one ====================================
const owner = db.team[0]
db.team[0] = { ...owner, role: 'admin', title: null, areas: [] }
db.me = { role: 'admin', ...ticks('owner') }
await fresh()
const offer = form().getByText('Nobody is the owner on the team yet.')
check(await offer.isVisible(), 'with no owner, the admin is offered the owner')
await form().getByRole('button', { name: 'Invite the owner' }).click()
check(
  (await job('Owner').getAttribute('aria-checked')) === 'true' &&
    (await form().getByRole('radio').count()) === 1,
  'Invite the owner picks Owner, alone',
)
check(
  (await ticked(form())) === 'true,true,true,true' &&
    (await form().getByText('The owner can do everything').isVisible()),
  "the owner's ticks are all on and fixed",
)
await shot('p3-owner-invite')
await form().getByRole('button', { name: 'Pick another job' }).click()
check((await form().getByRole('radio').count()) > 1, 'Pick another job brings the jobs back')
await form().getByRole('button', { name: 'Invite the owner' }).click()
await fill('Ola Test', 'ola@palm.test')
await send()
await page.getByText('ola@palm.test is invited.').waitFor()
check(sent('team_invite_position')?.p_role === 'owner', 'the owner invite is sent')
check(!(await offer.count()), 'while the owner invite waits, it is not offered again')
await row('Ola Test').getByRole('button', { name: 'Cancel' }).click()
await win.getByRole('button', { name: 'Cancel invitation' }).click()
await win.waitFor({ state: 'detached' })
check(count('team_cancel_invite') === 1, 'the admin may cancel the owner invite')
await form().getByText('Nobody is the owner on the team yet.').waitFor()
check(true, 'once cancelled, the owner is offered again')

// ===== 6. A 320 phone ========================================================
await page.setViewportSize({ width: 320, height: 700 })
await job('Supervisor').click()
const wide = await page.evaluate(() => document.documentElement.scrollWidth)
check(wide <= 320, `no sideways scroll at 320 with the areas open (${wide})`)
await shot('p4-areas-320')
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
db.team[0] = owner
db.me = { role: 'owner', ...ticks('owner'), id: USER.id }

await browser.close()
site.close()
finish('positions')
