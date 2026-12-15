// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/team.mjs: the Team screen and invites (BUILD A.2, A.3), in a real
 * browser with a stand-in Supabase that keeps the team and answers the
 * way 20261215070000_team.sql does.
 *
 * Checks: the owner invites (wrong email, no job, admin access only for a
 * supervisor, the email sent in small letters, a second invite refused,
 * the message copied), changes a job and sees it after a refresh, takes
 * someone off (asked first; Keep them sends nothing) and puts them back,
 * takes an invite back. The owner's own row and a manager's row (for a
 * manager) do not open; a manager cannot give the manager job. A plain
 * supervisor sees the list and changes nothing. Front desk has no Team
 * and a typed /team/ goes Home. Someone taken off is told so, not asked
 * to set up a venue. Widths 320, 390 and 1280.
 *
 * The emails are made up. Never a real person here.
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
  wifi_name: null,
  wifi_password: null,
  breakfast_from: null,
  breakfast_to: null,
  lunch_from: null,
  lunch_to: null,
  dinner_from: null,
  dinner_to: null,
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const day = '2026-12-01T09:00:00Z'
const person = (user_id, email, role, admin_access = false) => ({
  user_id,
  email,
  role,
  admin_access,
  joined_at: day,
  removed_at: null,
})
const db = {
  me: { role: 'owner', admin: false },
  gone: false,
  team: [
    person(USER.id, USER.email, 'owner'),
    person('u-manager', 'manager@palm.test', 'manager'),
    person('u-desk', 'desk@palm.test', 'front_desk'),
  ],
  invites: [],
  calls: [],
}
const isAdmin = () =>
  ['owner', 'manager'].includes(db.me.role) || (db.me.role === 'supervisor' && db.me.admin)
const seesAll = () => ['owner', 'manager', 'supervisor'].includes(db.me.role)
const refuse = (route, message, code = '42501') => json(route, { code, message }, 400)
// The rules of private.team_may.
const mayFor = (role) =>
  isAdmin() && role !== 'owner' && (role !== 'manager' || db.me.role === 'owner')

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
    return json(
      route,
      db.gone ? [] : [{ role: db.me.role, admin_access: db.me.admin, venue: VENUE }],
    )
  if (['/rest/v1/rooms', '/rest/v1/room_types', '/rest/v1/venue_photos'].includes(path))
    return json(route, [])
  if (['/rest/v1/stays', '/rest/v1/guests', '/rest/v1/payments'].includes(path))
    return json(route, [])
  if (path === '/rest/v1/rpc/room_tvs') return json(route, [])
  if (path === '/rest/v1/rpc/team_list') {
    if (!seesAll())
      return refuse(route, 'Only the owner, a manager or a supervisor can see the team')
    return json(
      route,
      db.team.map((m) => ({ ...m, is_me: m.user_id === USER.id })),
    )
  }
  if (path === '/rest/v1/venue_invites')
    return json(route, seesAll() ? db.invites.filter((i) => !i.gone) : [])
  if (path.startsWith('/rest/v1/rpc/team_')) db.calls.push({ path, body })
  if (path === '/rest/v1/rpc/team_invite') {
    if (!mayFor(body.p_role)) return refuse(route, 'Only the owner can do this for a manager')
    if (db.invites.some((i) => !i.gone && i.email === body.p_email))
      return refuse(route, 'duplicate key value', '23505')
    db.invites.push({
      id: `i-${db.invites.length + 1}`,
      email: body.p_email,
      role: body.p_role,
      admin_access: body.p_role === 'supervisor' && body.p_admin_access,
      invited_at: new Date().toISOString(),
    })
    return json(route, `i-${db.invites.length}`)
  }
  if (path === '/rest/v1/rpc/team_cancel_invite') {
    db.invites.find((i) => i.id === body.p_invite_id).gone = true
    return json(route, null)
  }
  const m = db.team.find((t) => t.user_id === body.p_user_id)
  if (['team_change', 'team_remove', 'team_restore'].some((n) => path.endsWith(n))) {
    if (!m || m.user_id === USER.id || !mayFor(m.role))
      return refuse(route, 'Nobody changes their own job or access')
    if (path.endsWith('team_change')) {
      m.role = body.p_role
      m.admin_access = body.p_role === 'supervisor' && body.p_admin_access
    }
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
const win = page.getByRole('dialog')
const calls = (name) => db.calls.filter((c) => c.path.endsWith(name))

// ===== 2. The owner: the list, from the menu =================================
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor()
await fromMenu(page, 'Team')
await page.waitForURL('**/team/')
await team().getByText('desk@palm.test').waitFor()
check(
  (await team().getByRole('heading', { name: 'On the team (3)' }).count()) === 1,
  'the owner reaches Team from the menu and sees 3 people',
)
check(
  !(await team()
    .getByRole('button', { name: new RegExp(USER.email) })
    .count()) && (await team().getByText('(you)').isVisible()),
  'the owner sees themselves, marked (you), and their row does not open',
)
check(
  (await team()
    .getByRole('button', { name: /desk@palm.test/ })
    .count()) === 1 &&
    (await team()
      .getByRole('button', { name: /manager@palm.test/ })
      .count()) === 1,
  'the owner can open front desk and the manager',
)
await shot('t1-owner-team-390')

// ===== 3. Inviting ===========================================================
await team().getByRole('button', { name: 'Invite someone' }).click()
await win.getByRole('heading', { name: 'Invite someone' }).waitFor()
await win.getByRole('button', { name: 'Invite', exact: true }).click()
check(
  await win.getByText('Please check the email address.').isVisible(),
  'an empty email is caught',
)
await win.getByLabel('Their email').fill('not an email')
await win.getByRole('button', { name: 'Invite', exact: true }).click()
check(
  await win.getByText('Please check the email address.').isVisible(),
  '"not an email" is caught',
)
await win.getByLabel('Their email').fill('  Chidi.Okafor@Palm.Test ')
await win.getByRole('button', { name: 'Invite', exact: true }).click()
check(await win.getByText('Please pick their job.').isVisible(), 'no job picked is caught')
check(calls('team_invite').length === 0, 'nothing was sent for a wrong invite')
const jobs = await win
  .getByRole('radiogroup', { name: 'Their job' })
  .getByRole('radio')
  .allInnerTexts()
check(
  jobs.includes('Manager') && !jobs.includes('Owner') && jobs.length === 7,
  `the owner may give 7 jobs, manager among them, never owner (${jobs.join(', ')})`,
)
await win.getByRole('radio', { name: 'Bar' }).click()
check(!(await win.getByText('What a supervisor may do').count()), 'bar has no admin access choice')
await win.getByRole('radio', { name: 'Supervisor' }).click()
await win.getByRole('radio', { name: 'Admin access' }).click()
await page.setViewportSize({ width: 320, height: 640 })
await shot('t2-invite-window-320')
const box = await win.boundingBox()
check(box && box.x >= 0 && box.x + box.width <= 320, 'the invite window fits a 320 phone')
await page.setViewportSize({ width: 390, height: 844 })
await win.getByRole('button', { name: 'Invite', exact: true }).click()
await page.getByText(/is invited as supervisor, admin access/).waitFor()
const sent = calls('team_invite')[0]?.body
check(
  sent?.p_email === 'chidi.okafor@palm.test' &&
    sent?.p_role === 'supervisor' &&
    sent?.p_admin_access === true,
  'the invite went once, in small letters, as a supervisor with admin access',
)
await page.getByRole('button', { name: 'Copy a message for them' }).click()
await page.getByText('Copied. Paste it in a message to them.').waitFor()
const message = await page.evaluate(() => navigator.clipboard.readText())
check(
  message.includes('/sign-in/') && message.includes('chidi.okafor@palm.test'),
  'the copied message has the sign in address and their email',
)
const waiting = page.locator('section[aria-labelledby="invites-title"]')
check(await waiting.getByText('chidi.okafor@palm.test').isVisible(), 'the invite shows as waiting')
await shot('t3-invited-390')

await team().getByRole('button', { name: 'Invite someone' }).click()
await win.getByLabel('Their email').fill('chidi.okafor@palm.test')
await win.getByRole('radio', { name: 'Bar' }).click()
await win.getByRole('button', { name: 'Invite', exact: true }).click()
check(
  await win.getByText('That email already has an invite waiting.').isVisible(),
  'a second invite for the same email is refused in plain words',
)
await page.keyboard.press('Escape')
check(!(await win.count()), 'Escape closes the invite window')

// ===== 4. Changing a job, refresh, taking off, putting back =================
await team()
  .getByRole('button', { name: /desk@palm.test/ })
  .click()
await win.getByRole('heading', { name: 'desk@palm.test' }).waitFor()
check(
  await win.getByRole('button', { name: 'Save' }).isDisabled(),
  'Save waits until something changes',
)
await win.getByRole('radio', { name: 'Bar' }).click()
await win.getByRole('button', { name: 'Save' }).click()
await page.getByText('desk@palm.test is now bar.').waitFor()
await page.reload()
await team().getByText('desk@palm.test').waitFor()
check(
  (await team()
    .getByRole('button', { name: /desk@palm.test, Bar/ })
    .count()) === 1,
  'after a refresh the job is still Bar',
)

const before = db.calls.length
await team()
  .getByRole('button', { name: /desk@palm.test/ })
  .click()
await win.getByRole('button', { name: 'Take off the team' }).click()
await win.getByRole('heading', { name: 'Take desk@palm.test off the team?' }).waitFor()
check(
  await win.getByText('Everything they did stays on record').isVisible(),
  'taking off asks first and says the record stays',
)
await shot('t4-take-off-390')
await win.getByRole('button', { name: 'Keep them' }).click()
await win.getByRole('button', { name: 'Close' }).click()
check(db.calls.length === before, 'Keep them, then Close, sent nothing')

await team()
  .getByRole('button', { name: /desk@palm.test/ })
  .click()
await win.getByRole('button', { name: 'Take off the team' }).click()
await win.getByRole('button', { name: 'Take them off' }).click()
const off = page.locator('section[aria-labelledby="off-title"]')
await off.getByText('desk@palm.test').waitFor()
check(
  (await team().getByRole('heading', { name: 'On the team (2)' }).count()) === 1,
  'taken off: they leave the team and show under Taken off',
)
await shot('t5-taken-off-390')
await off.getByRole('button', { name: 'Put back' }).click()
await page.getByText('desk@palm.test is back on the team.').waitFor()
check(!(await off.count()), 'Put back returns them to the team')

await waiting.getByRole('button', { name: 'Take back' }).click()
await page.getByText('The invite for chidi.okafor@palm.test is taken back.').waitFor()
check(!(await waiting.count()), 'Take back removes the waiting invite')

// ===== 5. A manager: no manager job, the manager row does not open =========
db.me = { role: 'manager', admin: false }
db.team.find((t) => t.user_id === USER.id).role = 'manager'
db.team.find((t) => t.user_id === 'u-manager').role = 'owner'
await page.reload()
await team().getByText('desk@palm.test').waitFor()
check(
  !(await team()
    .getByRole('button', { name: /manager@palm.test/ })
    .count()),
  "a manager cannot open the owner's row",
)
await team().getByRole('button', { name: 'Invite someone' }).click()
const managerJobs = await win.getByRole('radio').allInnerTexts()
check(!managerJobs.includes('Manager'), 'a manager cannot give the manager job')
await page.keyboard.press('Escape')

// ===== 6. A plain supervisor sees, changes nothing ============================
db.me = { role: 'supervisor', admin: false }
await page.reload()
await team().getByText('desk@palm.test').waitFor()
check(
  !(await page.getByRole('button', { name: 'Invite someone' }).count()) &&
    !(await team().getByRole('button').count()) &&
    (await page.getByText('invites people and changes jobs').isVisible()),
  'a plain supervisor sees the team, with no button to change it',
)
await shot('t6-supervisor-team-390')

// ===== 7. Front desk: no Team ================================================
db.me = { role: 'front_desk', admin: false }
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { level: 1, name: /^Good/ }).waitFor()
await page.getByRole('button', { name: 'Menu', exact: true }).click()
const deskMenu = await page.getByRole('menu', { name: 'Menu' }).innerText()
await page.keyboard.press('Escape')
check(!deskMenu.includes('Team'), 'front desk has no Team in the menu')
await page.goto(`${site.base}/team/`)
await page.waitForURL('**/home/')
check(true, 'a typed /team/ sends front desk Home')

// ===== 8. Someone taken off is told so =======================================
db.gone = true
await page.goto(`${site.base}/home/`)
await page.getByRole('heading', { name: 'You are no longer on the team' }).waitFor()
check(
  (await page.getByText('The Palm Court has taken you off its team.').isVisible()) &&
    !(await page.getByRole('heading', { name: 'Set up your venue' }).count()),
  'someone taken off is told which venue, not asked to set one up',
)
await shot('t7-gone-390')
await page.getByRole('button', { name: 'Set up a venue of your own' }).click()
check(
  await page.getByRole('heading', { name: 'Set up your venue' }).isVisible(),
  'they can still set up a venue of their own',
)
db.gone = false

// ===== 9. Widths =============================================================
db.me = { role: 'owner', admin: false }
db.team.find((t) => t.user_id === USER.id).role = 'owner'
db.team.find((t) => t.user_id === 'u-manager').role = 'manager'
db.team.find((t) => t.user_id === 'u-desk').removed_at = new Date().toISOString()
db.invites.push({
  id: 'i-9',
  email: 'a.very.long.email.address.for.housekeeping@palm-court-hotel.test',
  role: 'housekeeping',
  admin_access: false,
  invited_at: day,
})
for (const width of [320, 1280]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/team/`)
  await team().getByText('manager@palm.test').waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  await shot(`t8-owner-team-${width}`)
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('team')
