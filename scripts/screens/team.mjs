// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/team.mjs: Team, the Rhema way (OPEN.md 45; BUILD A.2, A.3), in a
 * real browser with the stand-in Supabase in team-db.mjs. Titles, areas
 * and the owner invite are in positions.mjs.
 *
 * Checks: the Staff and Invite tabs, and a refresh stays on the tab; the
 * invite form (no name, a one letter name, a wrong email, no job: each
 * caught, nothing sent); a job sets the ticks, a manager's are fixed, an
 * admin changes one; what is sent; Invitations (Waiting, Expired,
 * Cancelled; Copy link with the email in it; Cancel asks first, Keep it
 * sends nothing; Send again); the link fills in the sign in email;
 * inviting someone taken off before (Cancel, Keep the old job); a person's
 * window (name and ticks saved, and still there after a refresh; take off
 * asked first; Put back). A manager cannot give manager or admin, or open the owner.
 * A plain supervisor sees and changes nothing. Ticks decide: kitchen with
 * "see everything" has Team; front desk with admin access can invite;
 * front desk without has no Team. Someone taken off is told so. Widths
 * 320, 390, 768 and 1280.
 *
 * The names and emails are made up. Never a real person here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/team.mjs [folder for screenshots]
 */
import {
  SUPA,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
  asking,
  typePin,
  layoutWordFaults,
  HOME_HEADING,
} from './lib.mjs'

import { db, supabase, ticks } from './team-db.mjs'

const SHOTS = shotsFolder()
const site = serve()

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await context.grantPermissions(['clipboard-read', 'clipboard-write'])
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const team = () => page.locator('section[aria-labelledby="team-title"]')
const form = () => page.locator('section[aria-labelledby="invite-title"]')
const list = () => page.locator('section[aria-labelledby="invitations-title"]')
const win = page.getByRole('dialog')
const calls = (name) => db.calls.filter((c) => c.path.endsWith(name))
// The Access list folds; an admin or a manager gets one line instead of it.
const access = (where) => where.locator('details').filter({ hasText: 'Access' })
const ticked = async (where) => {
  if (!(await access(where).count())) return 'everything'
  const out = []
  for (let n = 0; n < 5; n++)
    out.push(await access(where).locator('input[type=checkbox]').nth(n).isChecked())
  return out.join(',')
}
const unfold = async (where) => {
  if (!(await access(where).evaluate((d) => d.open))) await access(where).locator('summary').click()
}
const pick = (where, role) =>
  where.getByLabel('Role', { exact: true }).selectOption({ label: role })
const roles = (where) => where.getByLabel('Role', { exact: true }).locator('option').allInnerTexts()
const go = (tab) => page.getByLabel('Show', { exact: true }).selectOption({ label: tab })
const send = () => form().getByRole('button', { name: 'Send invitation' }).click()
const said = (words) =>
  form()
    .getByRole('alert')
    .filter({ hasText: words })
    .waitFor({ timeout: 5000 })
    .then(() => true)
    .catch(() => false)

// ===== 2. The admin: the Staff tab, from the menu ============================
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { level: 1, name: HOME_HEADING }).waitFor()
await page.getByRole('link', { name: 'Admin' }).filter({ visible: true }).click()
await page.waitForURL('**/admin/')
await team().getByText('Ngozi Ade').waitFor()
check(
  (await page.getByLabel('Show', { exact: true }).locator('option').allInnerTexts())
    .join('|')
    .startsWith('Staff|Invite|Activity|'),
  'Admin opens on the people: Staff, Invite, Activity, then the rest',
)
check(
  (await team().getByRole('heading', { name: 'On the team (3)' }).count()) === 1 &&
    (await team().getByText('manager@palm.test · Manager').isVisible()) &&
    (await team().getByText('desk@palm.test', { exact: true }).isVisible()),
  'people show by name with their email and job; no name shows the email',
)
check(
  (await team()
    .getByRole('button', { name: /Amaka Nwosu/ })
    .count()) === 1 && (await team().getByText('(you)').isVisible()),
  "the admin's own row is marked (you) and opens, as in Rhema",
)
await shot('t1-staff-390')

// ===== 3. The invite form ====================================================
await go('Invite')
await form().waitFor()
check(page.url().endsWith('?tab=invite'), 'the Invite tab is kept in the address')
await send()
check(await said('Please type their full name.'), 'no name is caught')
await form().getByLabel('Full name').fill('C')
await send()
check(await said('Please type their full name.'), 'a one letter name is caught')
await form().getByLabel('Full name').fill('  Chidi   Okafor ')
await form().getByLabel('Email').fill('not an email')
await send()
check(await said('Please check the email address.'), '"not an email" is caught')
await form().getByLabel('Email').fill('  Chidi.Okafor@Palm.Test ')
check(calls('team_invite_position').length === 0, 'nothing was sent for a wrong invite')
const jobs = await roles(form())
check(
  jobs.length === 8 &&
    jobs.includes('Manager') &&
    jobs.includes('Admin') &&
    !jobs.includes('Owner'),
  `an admin may give 8 roles, manager and admin among them, never owner (${jobs.join(', ')})`,
)
check(
  (await ticked(form())) === 'true,true,false,true,false' &&
    (await access(form()).getByText('3 of 5 on').isVisible()) &&
    !(await access(form()).evaluate((d) => d.open)),
  'the form starts as front desk: desk, guests and pairing, the list folded, 3 of 5 on',
)
await pick(form(), 'Bar')
check((await ticked(form())) === 'false,false,false,false,false', 'bar ticks nothing')
await pick(form(), 'Manager')
check(
  (await ticked(form())) === 'everything' &&
    (await form().getByText('A manager can do everything.').isVisible()),
  'a manager has everything, and the form says so',
)
await pick(form(), 'Supervisor')
check((await ticked(form())) === 'false,true,true,false,false', 'a supervisor sees everything')
await unfold(form())
await form().getByText('Admin: set up the venue').click()
await shot('t2-invite-form-390')
await send()
await page.getByText('chidi.okafor@palm.test is invited.').waitFor()
const sent = calls('team_invite_position')[0]?.body
check(
  calls('team_invite_position').length === 1 &&
    sent.p_full_name === 'Chidi Okafor' &&
    sent.p_email === 'chidi.okafor@palm.test' &&
    sent.p_role === 'supervisor' &&
    sent.p_admin === true &&
    sent.p_all === true &&
    sent.p_desk === false,
  'sent once: the name tidied, the email in small letters, supervisor, ticks as set',
)
check(
  (await form().getByLabel('Full name').inputValue()) === '' &&
    (await form().getByLabel('Email').inputValue()) === '',
  'the form empties after sending',
)
const row = (name) => list().getByRole('listitem').filter({ hasText: name })
check(
  (await row('Chidi Okafor').getByText('Waiting').isVisible()) &&
    (await row('Chidi Okafor').getByText('Waits 14 more days').isVisible()) &&
    (await row('Chidi Okafor').getByText('Supervisor, whole hotel, admin access').isVisible()),
  'Invitations: Chidi Okafor waiting, 14 days, supervisor with admin access',
)
check(
  (await row('Bola Late').getByText('Expired').isVisible()) &&
    (await row('Bola Late').getByRole('button', { name: 'Send again' }).isVisible()),
  'an invitation over 14 days old shows Expired, with Send again',
)
await shot('t3-invited-390')
await page.reload()
await list().getByText('Chidi Okafor').waitFor()
check(
  (await page.getByLabel('Show', { exact: true }).inputValue()) === 'invite',
  'after a refresh the Invite tab is still open, and the invitation is there',
)

// Copy link, and the link fills in the sign in email.
await row('Chidi Okafor').getByRole('button', { name: 'Copy link' }).click()
await row('Chidi Okafor').getByRole('button', { name: 'Copied' }).waitFor()
const copied = await page.evaluate(() => navigator.clipboard.readText())
const link = copied.match(/https?:\/\/\S+/)?.[0]
check(
  copied.includes('Hello Chidi Okafor') &&
    link?.includes('/sign-in/?email=chidi.okafor%40palm.test'),
  'the copied message greets them by name and has the link with their email',
)
const fresh = await browser.newContext({ viewport: { width: 390, height: 844 } })
await fresh.route(`${SUPA}/**`, (r) => json(r, {}))
const signIn = await fresh.newPage()
await signIn.goto(link)
await signIn.getByRole('heading', { name: 'Sign in' }).waitFor()
await signIn.waitForFunction(
  () => document.querySelector('input[type=email]')?.value === 'chidi.okafor@palm.test',
)
check(true, 'the link opens sign in with their email typed in')
await fresh.close()

// A second invite for the same email.
await form().getByLabel('Full name').fill('Chidi Okafor')
await form().getByLabel('Email').fill('chidi.okafor@palm.test')
await pick(form(), 'Bar')
await send()
check(
  await said('That email already has an invite waiting.'),
  'a second invite for the same email is refused in plain words',
)

// Cancel asks first; Keep it sends nothing; then Send again.
const before = db.calls.length
await row('Chidi Okafor').getByRole('button', { name: 'Cancel' }).click()
await win.getByRole('heading', { name: 'Cancel the invitation for Chidi Okafor?' }).waitFor()
await shot('t4-cancel-390')
await win.getByRole('button', { name: 'Keep it' }).click()
check(db.calls.length === before && !(await win.count()), 'Keep it closes and sends nothing')
await row('Chidi Okafor').getByRole('button', { name: 'Cancel' }).click()
await win.getByRole('button', { name: 'Cancel invitation' }).click()
await row('Chidi Okafor').getByText('Cancelled', { exact: true }).waitFor()
check(true, 'cancelled: the invitation shows Cancelled')
await row('Chidi Okafor').getByRole('button', { name: 'Send again' }).click()
await row('Chidi Okafor').getByText('Waiting').waitFor()
const again = calls('team_invite_position').at(-1).body
check(
  (await row('Chidi Okafor').count()) === 1 && again.p_role === 'supervisor' && again.p_admin,
  'Send again: one line, waiting, with the same job and ticks',
)

// ===== 4. Someone taken off before ===========================================
await form().getByLabel('Full name').fill('Emeka Obi')
await form().getByLabel('Email').fill('old@palm.test')
await pick(form(), 'Kitchen')
const count = calls('team_invite_position').length
await send()
await win.getByRole('heading', { name: 'This person was taken off before' }).waitFor()
check(
  await win.getByText('Last time they were bar. Keep that job, or use the new one?').isVisible(),
  'inviting someone taken off before says so, with their old job',
)
await shot('t5-taken-off-before-390')
await win.getByRole('button', { name: 'Cancel' }).click()
check(calls('team_invite_position').length === count, 'Cancel sends nothing')
await send()
await win.getByRole('button', { name: 'Keep bar' }).click()
await page.getByText('old@palm.test is invited.').waitFor()
check(calls('team_invite_position').at(-1).body.p_role === 'bar', 'Keep bar invites them as bar')

// ===== 5. A person's window: name and ticks, refresh, take off ==============
await go('Staff')
await team()
  .getByRole('button', { name: /desk@palm.test/ })
  .click()
await win.getByRole('heading', { name: 'desk@palm.test' }).waitFor()
check(await win.getByRole('button', { name: 'Save' }).isDisabled(), 'Save waits for a change')
check((await ticked(win)) === 'true,true,false,true,false', 'their window shows their ticks')
await win.getByLabel('Full name').fill('Ada Obi')
await win.getByText('Check guests in and out').click()
await shot('t6-person-390')
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('Saved. Ada Obi is front desk.').waitFor()
await page.reload()
await team()
  .getByRole('button', { name: /Ada Obi/ })
  .click()
check(
  (await ticked(win)) === 'false,true,false,true,false' &&
    (await win.getByLabel('Full name').inputValue()) === 'Ada Obi',
  'after a refresh the name and the unticked desk are kept',
)
await win.getByRole('button', { name: 'Take off the team' }).click()
const ask = asking(page)
await ask.getByRole('heading', { name: 'Take Ada Obi off the team?' }).waitFor()
await ask.getByRole('button', { name: 'Cancel' }).click()
check(
  (await page.getByRole('dialog').count()) === 1,
  'Cancel on "Take off?" keeps the window open and Ada on the team',
)
await win.getByRole('button', { name: 'Take off the team' }).click()
await typePin(page, '1111')
await ask.getByText('That PIN is not right').waitFor()
await typePin(page)
const off = page.locator('section[aria-labelledby="off-title"]')
await off.getByText('Ada Obi').waitFor()
await off.getByRole('listitem').filter({ hasText: 'Ada Obi' }).getByRole('button').click()
await page.getByText('Ada Obi is back on the team.').waitFor()
check(true, 'take off asks first with the PIN, then Put back returns them')

// ===== 6. Others: a manager, a plain supervisor, the ticks decide ==========
const asMe = async (role, extra = {}) => {
  db.me = { role, ...ticks(role), ...extra }
  await page.goto(`${site.base}/team/`)
}
const inviteTab = async () => {
  await page.waitForURL('**/admin/?tab=staff')
  await go('Invite')
  await form().waitFor()
}
db.team[0].role = 'manager'
db.team[1].role = 'admin'
await asMe('manager')
await team().getByText('Ngozi Ade').waitFor()
check(
  !(await team()
    .getByRole('button', { name: /Ngozi Ade/ })
    .count()),
  "a manager cannot open an admin's row",
)
await inviteTab()
check(
  !(await roles(form())).some((j) => j === 'Manager' || j === 'Admin'),
  'a manager who did not set the venue up cannot give manager or admin',
)
db.team[0].role = 'admin'
db.team[1].role = 'manager'

await asMe('supervisor')
await team().getByText('Ngozi Ade').waitFor()
check(
  !(await page.getByLabel('Show', { exact: true }).count()) &&
    !(await team().getByRole('button').count()) &&
    !(await list().getByRole('button').count()) &&
    (await list().getByText('Chidi Okafor').isVisible()),
  'a plain supervisor sees the team and invitations, no tabs, no buttons',
)
await shot('t7-supervisor-390')

await asMe('kitchen', { can_all: true })
await team().getByText('Ngozi Ade').waitFor()
check(
  !(await page.getByLabel('Show', { exact: true }).count()),
  'kitchen with "see everything" sees the team, no Admin tabs',
)
await asMe('front_desk', { admin_access: true })
await inviteTab()
check(true, 'front desk given admin access can invite')
await asMe('front_desk')
await page.waitForURL('**/home/')
check(true, 'front desk without the ticks: a typed /team/ goes Home')

// ===== 7. Someone taken off is told so =======================================
db.gone = true
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { name: 'You are no longer on the team' }).waitFor()
check(
  await page.getByText('The Palm Court has taken you off its team.').isVisible(),
  'someone taken off is told which venue',
)
db.gone = false

// ===== 8. Widths =============================================================
db.me = { role: 'admin', ...ticks('admin') }
for (const width of [320, 768, 1280]) {
  await page.setViewportSize({ width, height: 900 })
  for (const tab of ['staff', 'invite']) {
    await page.goto(`${site.base}/admin/?tab=${tab}`)
    await page.getByText('Ngozi Ade').or(list().getByText('Chidi Okafor')).first().waitFor()
    const wide = await page.evaluate(() => document.documentElement.scrollWidth)
    check(wide <= width, `no sideways scroll at ${width}, ${tab} (${wide})`)
    {
      const faults = await layoutWordFaults(page)
      check(faults.length === 0, `nothing wraps or spills at ${width} (${faults.join(' | ')})`)
    }
    await shot(`t8-${tab}-${width}`)
  }
}
await page.setViewportSize({ width: 320, height: 640 })
await page.goto(`${site.base}/team/#invite`)
await list().getByText('Chidi Okafor').waitFor()
await shot('t9-invite-320')
await row('Chidi Okafor').getByRole('button', { name: 'Cancel' }).click()
const box = await win.boundingBox()
check(box && box.x >= 0 && box.x + box.width <= 320, 'the cancel window fits a 320 phone')

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('team')
