// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/team.mjs: Team, the Rhema way (OPEN.md 45; BUILD A.2, A.3), in a
 * real browser with a stand-in Supabase that keeps the team and answers
 * the way 20261215070000_team.sql and 20261215090000_invite_ticks.sql do.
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
  USER,
  check,
  chromium,
  finish,
  fromMenu,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 1. A stand-in database ================================================
const VENUE = {
  id: '00000000-0000-0000-0000-0000000000c1',
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const day = '2026-12-01T09:00:00Z'
const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString()
const TICKS = {
  owner: [true, true, true, true],
  manager: [true, true, true, true],
  supervisor: [false, true, true, false],
  front_desk: [true, true, false, false],
}
const ticks = (role) => {
  const [can_desk, can_guests, can_all, admin_access] = TICKS[role] ?? [false, false, false, false]
  return { can_desk, can_guests, can_all, admin_access }
}
const person = (user_id, email, role, full_name = null) => ({
  user_id,
  email,
  full_name,
  role,
  ...ticks(role),
  joined_at: day,
  removed_at: null,
})
const db = {
  me: { role: 'owner', ...ticks('owner') },
  gone: false,
  team: [
    person(USER.id, USER.email, 'owner', 'Amaka Nwosu'),
    person('u-manager', 'manager@palm.test', 'manager', 'Ngozi Ade'),
    person('u-desk', 'desk@palm.test', 'front_desk'),
    { ...person('u-old', 'old@palm.test', 'bar', 'Emeka Obi'), removed_at: ago(40) },
  ],
  invites: [
    {
      id: 'i-old',
      email: 'late@palm.test',
      full_name: 'Bola Late',
      role: 'housekeeping',
      ...ticks('housekeeping'),
      invited_at: ago(20),
      cancelled_at: null,
    },
  ],
  calls: [],
}
const isAdmin = () => ['owner', 'manager'].includes(db.me.role) || db.me.admin_access
const seesAll = () => isAdmin() || db.me.can_all
const refuse = (route, message, code = '42501') => json(route, { code, message }, 400)
const mayFor = (role) =>
  isAdmin() && role !== 'owner' && (role !== 'manager' || db.me.role === 'owner')
const open = (i) => !i.cancelled_at && Date.parse(i.invited_at) > Date.now() - 14 * 86_400_000

async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  const body = req.postData() ? JSON.parse(req.postData()) : {}
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/rpc/team_accept') return json(route, 0)
  if (path === '/rest/v1/rpc/team_gone')
    return json(route, db.gone ? [{ venue_name: VENUE.name }] : [])
  if (path === '/rest/v1/venue_members')
    return json(route, db.gone ? [] : [{ ...db.me, venue: VENUE }])
  if (
    ['/rest/v1/rooms', '/rest/v1/room_types', '/rest/v1/venue_photos', '/rest/v1/stays'].includes(
      path,
    ) ||
    ['/rest/v1/guests', '/rest/v1/payments', '/rest/v1/rpc/room_tvs'].includes(path)
  )
    return json(route, [])
  if (path === '/rest/v1/rpc/team_list') {
    if (!seesAll()) return refuse(route, 'Only someone who sees everything can see the team')
    return json(
      route,
      db.team.map((m) => ({ ...m, is_me: m.user_id === USER.id })),
    )
  }
  if (path === '/rest/v1/venue_invites')
    return json(route, seesAll() ? [...db.invites].reverse() : [])
  if (path.startsWith('/rest/v1/rpc/team_')) db.calls.push({ path, body })
  if (path === '/rest/v1/rpc/team_invite_person') {
    if (!mayFor(body.p_role)) return refuse(route, 'Only the owner can do this for a manager')
    if (!body.p_full_name || body.p_full_name.trim().length < 2)
      return refuse(route, 'full_name', '23514')
    if (db.invites.some((i) => open(i) && i.email === body.p_email))
      return refuse(route, 'duplicate key value', '23505')
    const id = `i-${db.invites.length + 1}`
    db.invites.push({
      id,
      email: body.p_email,
      full_name: body.p_full_name.trim(),
      role: body.p_role,
      admin_access: body.p_admin,
      can_desk: body.p_desk,
      can_guests: body.p_guests,
      can_all: body.p_all,
      invited_at: new Date().toISOString(),
      cancelled_at: null,
    })
    return json(route, id)
  }
  if (path === '/rest/v1/rpc/team_cancel_invite') {
    db.invites.find((i) => i.id === body.p_invite_id).cancelled_at = new Date().toISOString()
    return json(route, null)
  }
  const m = db.team.find((t) => t.user_id === body.p_user_id)
  if (['team_update', 'team_remove', 'team_restore'].some((n) => path.endsWith(n))) {
    if (!m || m.user_id === USER.id || !mayFor(m.role))
      return refuse(route, 'Nobody changes their own job or access')
    if (path.endsWith('team_update'))
      Object.assign(m, {
        full_name: body.p_full_name ?? m.full_name,
        role: body.p_role,
        can_desk: body.p_desk,
        can_guests: body.p_guests,
        can_all: body.p_all,
        admin_access: body.p_admin,
      })
    if (path.endsWith('team_remove')) m.removed_at = new Date().toISOString()
    if (path.endsWith('team_restore')) m.removed_at = null
    return json(route, null)
  }
  return json(route, { message: `not stood in: ${req.method()} ${path}` }, 404)
}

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
const tick = (where, n) => where.getByRole('checkbox').nth(n)
const ticked = async (where) => {
  const out = []
  for (let n = 0; n < 4; n++) out.push(await tick(where, n).isChecked())
  return out.join(',')
}
const send = () => form().getByRole('button', { name: 'Send invitation' }).click()
const said = (words) =>
  form()
    .getByRole('alert')
    .filter({ hasText: words })
    .waitFor({ timeout: 5000 })
    .then(() => true)
    .catch(() => false)

// ===== 2. The owner: the Staff tab, from the menu ============================
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor()
await fromMenu(page, 'Team')
await page.waitForURL('**/team/')
await team().getByText('Ngozi Ade').waitFor()
check(
  (await page.getByRole('tab').allInnerTexts()).join('|') === 'Staff|Invite',
  'the owner sees two tabs, Staff and Invite',
)
check(
  (await team().getByRole('heading', { name: 'On the team (3)' }).count()) === 1 &&
    (await team().getByText('manager@palm.test · Manager').isVisible()) &&
    (await team().getByText('desk@palm.test', { exact: true }).isVisible()),
  'people show by name with their email and job; no name shows the email',
)
check(
  !(await team()
    .getByRole('button', { name: /Amaka Nwosu/ })
    .count()) && (await team().getByText('(you)').isVisible()),
  "the owner's own row is marked (you) and does not open",
)
await shot('t1-staff-390')

// ===== 3. The invite form ====================================================
await page.getByRole('tab', { name: 'Invite' }).click()
await form().waitFor()
check(page.url().endsWith('#invite'), 'the Invite tab is kept in the address')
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
await send()
check(await said('Please pick their job.'), 'no job picked is caught')
check(calls('team_invite_person').length === 0, 'nothing was sent for a wrong invite')
const jobs = await form().getByRole('radio').allInnerTexts()
check(
  jobs.length === 8 &&
    jobs.includes('Manager') &&
    jobs.includes('Admin') &&
    !jobs.includes('Owner'),
  `the owner may give 8 jobs, manager and admin among them, never owner (${jobs.join(', ')})`,
)
check((await ticked(form())) === 'false,false,false,false', 'no job yet: no ticks')
check(await tick(form(), 0).isDisabled(), 'no job yet: the ticks wait for a job')
await form().getByRole('radio', { name: 'Bar' }).click()
check(
  !(await form().getByText('Please pick their job.').count()),
  'picking a job clears the warning',
)
await form().getByRole('radio', { name: 'Front desk' }).click()
check((await ticked(form())) === 'true,true,false,false', 'front desk ticks desk and guests')
await form().getByRole('radio', { name: 'Bar' }).click()
check((await ticked(form())) === 'false,false,false,false', 'bar ticks nothing')
await form().getByRole('radio', { name: 'Manager' }).click()
check(
  (await ticked(form())) === 'true,true,true,true' &&
    (await tick(form(), 3).isDisabled()) &&
    (await form().getByText('A manager can do everything').isVisible()),
  'a manager has every tick, fixed, and the form says why',
)
await form().getByRole('radio', { name: 'Supervisor' }).click()
check((await ticked(form())) === 'false,true,true,false', 'a supervisor sees everything')
await form().getByText('Admin: set up the venue').click()
await shot('t2-invite-form-390')
await send()
await page.getByText('chidi.okafor@palm.test is invited.').waitFor()
const sent = calls('team_invite_person')[0]?.body
check(
  calls('team_invite_person').length === 1 &&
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
    (await row('Chidi Okafor').getByText('Supervisor, admin access').isVisible()),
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
  (await page.getByRole('tab', { name: 'Invite' }).getAttribute('aria-selected')) === 'true',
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
await form().getByRole('radio', { name: 'Bar' }).click()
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
const again = calls('team_invite_person').at(-1).body
check(
  (await row('Chidi Okafor').count()) === 1 && again.p_role === 'supervisor' && again.p_admin,
  'Send again: one line, waiting, with the same job and ticks',
)

// ===== 4. Someone taken off before ===========================================
await form().getByLabel('Full name').fill('Emeka Obi')
await form().getByLabel('Email').fill('old@palm.test')
await form().getByRole('radio', { name: 'Kitchen' }).click()
const count = calls('team_invite_person').length
await send()
await win.getByRole('heading', { name: 'This person was taken off before' }).waitFor()
check(
  await win.getByText('Last time they were bar. Keep that job, or use the new one?').isVisible(),
  'inviting someone taken off before says so, with their old job',
)
await shot('t5-taken-off-before-390')
await win.getByRole('button', { name: 'Cancel' }).click()
check(calls('team_invite_person').length === count, 'Cancel sends nothing')
await send()
await win.getByRole('button', { name: 'Keep bar' }).click()
await page.getByText('old@palm.test is invited.').waitFor()
check(calls('team_invite_person').at(-1).body.p_role === 'bar', 'Keep bar invites them as bar')

// ===== 5. A person's window: name and ticks, refresh, take off ==============
await page.getByRole('tab', { name: 'Staff' }).click()
await team()
  .getByRole('button', { name: /desk@palm.test/ })
  .click()
await win.getByRole('heading', { name: 'desk@palm.test' }).waitFor()
check(await win.getByRole('button', { name: 'Save' }).isDisabled(), 'Save waits for a change')
check((await ticked(win)) === 'true,true,false,false', 'their window shows their ticks')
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
  (await ticked(win)) === 'false,true,false,false' &&
    (await win.getByLabel('Full name').inputValue()) === 'Ada Obi',
  'after a refresh the name and the unticked desk are kept',
)
await win.getByRole('button', { name: 'Take off the team' }).click()
await win.getByRole('heading', { name: 'Take Ada Obi off the team?' }).waitFor()
await win.getByRole('button', { name: 'Take them off' }).click()
const off = page.locator('section[aria-labelledby="off-title"]')
await off.getByText('Ada Obi').waitFor()
await off.getByRole('listitem').filter({ hasText: 'Ada Obi' }).getByRole('button').click()
await page.getByText('Ada Obi is back on the team.').waitFor()
check(true, 'take off asks first, then Put back returns them')

// ===== 6. Others: a manager, a plain supervisor, the ticks decide ==========
const asMe = async (role, extra = {}) => {
  db.me = { role, ...ticks(role), ...extra }
  await page.goto(`${site.base}/team/`)
}
db.team[0].role = 'manager'
db.team[1].role = 'owner'
await asMe('manager')
await team().getByText('Ngozi Ade').waitFor()
check(
  !(await team()
    .getByRole('button', { name: /Ngozi Ade/ })
    .count()),
  "a manager cannot open the owner's row",
)
await page.getByRole('tab', { name: 'Invite' }).click()
check(
  !(await form().getByRole('radio').allInnerTexts()).some((j) => j === 'Manager' || j === 'Admin'),
  'a manager who did not set the venue up cannot give manager or admin',
)
db.team[0].role = 'owner'
db.team[1].role = 'manager'

await asMe('supervisor')
await team().getByText('Ngozi Ade').waitFor()
check(
  !(await page.getByRole('tab').count()) &&
    !(await team().getByRole('button').count()) &&
    !(await list().getByRole('button').count()) &&
    (await list().getByText('Chidi Okafor').isVisible()),
  'a plain supervisor sees the team and invitations, no tabs, no buttons',
)
await shot('t7-supervisor-390')

await asMe('kitchen', { can_all: true })
await team().getByText('Ngozi Ade').waitFor()
check(
  !(await page.getByRole('tab').count()),
  'kitchen with "see everything" sees the team, no invite',
)
await asMe('front_desk', { admin_access: true })
await page.getByRole('tab', { name: 'Invite' }).waitFor()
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
db.me = { role: 'owner', ...ticks('owner') }
for (const width of [320, 768, 1280]) {
  await page.setViewportSize({ width, height: 900 })
  for (const tab of ['', '#invite']) {
    // A change of hash alone does not reload the page: go Home first.
    await page.goto(`${site.base}/home/`)
    await page.goto(`${site.base}/team/${tab}`)
    await page.getByText('Ngozi Ade').or(list().getByText('Chidi Okafor')).first().waitFor()
    const wide = await page.evaluate(() => document.documentElement.scrollWidth)
    check(wide <= width, `no sideways scroll at ${width}${tab} (${wide})`)
    await shot(`t8-team${tab ? '-invite' : ''}-${width}`)
  }
}
await page.setViewportSize({ width: 320, height: 640 })
await page.goto(`${site.base}/home/`)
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
