// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv-rooms.mjs: more than one TV in a room, and who may pair. A room
 * that has a TV takes one more, by name, or has it replaced. Front desk pairs
 * and names, and never unpairs; somebody without the tick is told who can.
 */
import {
  SUPA,
  asking,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'
import { ROOMS, made, staff, supabase } from './tvs-db.mjs'

const SHOTS = shotsFolder()
const site = serve()
const browser = await chromium.launch()
const errors = []
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const nudges = []
await context.route(`${site.base}/api/tv/nudge`, (route) => {
  nudges.push(1)
  return json(route, { ok: true })
})
const page = await context.newPage()
page.on('pageerror', (e) => errors.push(e.message))
const form = page.getByRole('form', { name: 'Pair a TV' })
const list = page.getByRole('region', { name: 'Your TVs' })
const tile = (n) => list.getByRole('button', { name: new RegExp(`^${n}\\b`) })
const press = (name) => form.getByRole('button', { name }).click()
staff.tvs = [made(ROOMS[1].id)]

// ===== 1. A room that has a TV already: one more, or in its place =============
const window2 = asking(page)
const choose = async (name) => {
  await page.goto(`${site.base}/tvs/?code=KMRTXH`)
  await form.getByLabel('Which room is the TV in?').selectOption({ label: name })
  await press('Pair with Room 102')
}
await choose('102 (has a TV)')
check(
  await window2
    .getByText('Is this one more TV for the room, or does it replace another?')
    .isVisible(),
  'a room with a TV asks first: one more, or replace it',
)
const before = staff.pairCalls
await window2.getByRole('button', { name: 'Pair the TV' }).click()
check((await window2.getByRole('alert').innerText()).includes('pick one'), 'no answer is refused')
await window2.getByRole('radio', { name: 'One more TV' }).click()
await window2.getByRole('button', { name: 'Pair the TV' }).click()
check(
  (await window2.getByRole('alert').innerText()).includes('which TV it is'),
  'one more TV needs its name',
)
await page.screenshot({ path: `${SHOTS}/t4b-one-more-390.png` })
await window2.getByRole('button', { name: 'Cancel' }).click()
check(staff.pairCalls === before, 'Cancel changes nothing')
await press('Pair with Room 102')
await window2.getByRole('radio', { name: 'One more TV' }).click()
await window2.getByLabel('Which TV is it?').selectOption({ label: 'Bedroom' })
await window2.getByRole('button', { name: 'Pair the TV' }).click()
await form.getByText('Room 102 has its Bedroom TV').waitFor()
check(
  staff.tvs.length === 2 && staff.sent.p_name === 'Bedroom' && staff.sent.p_replace === null,
  'one more TV is added by name, and the first one stays',
)
await tile(102).getByText('2 TVs, on').waitFor()
check(nudges.length === 0, 'nothing was taken off, so no TV is told to let go')

// Three choices now: one more, or which one to replace.
await choose('102 (2 TVs)')
await window2.getByRole('radio', { name: 'Replace a TV' }).click()
await window2.getByRole('button', { name: 'Pair the TV' }).click()
check(
  (await window2.getByRole('alert').innerText()).includes('pick the TV'),
  'which TV it replaces must be picked',
)
await window2.getByRole('button', { name: 'Bedroom', exact: true }).click()
check(
  await window2.getByText('The TV “Bedroom” stops showing this room').isVisible(),
  'replacing says which TV stops, by name',
)
await page.screenshot({ path: `${SHOTS}/t4c-replace-390.png` })
const spills = await window2.evaluate((w) => w.scrollWidth > w.clientWidth)
check(!spills, 'the choices fit the window')
const bedroom = staff.tvs.find((t) => t.name === 'Bedroom').tv_id
await window2.getByRole('button', { name: 'Pair the TV' }).click()
await form.getByText('Room 102 has its TV').waitFor()
check(
  staff.sent.p_replace === bedroom && staff.tvs.length === 2 && nudges.length === 1,
  'only the TV named is replaced, and it is told at once',
)

// The room's window: pick the TV, then name it. Other takes any name.
await tile(102).click()
await page.screenshot({ path: `${SHOTS}/t4d-two-tvs-390.png` })
await window2.getByRole('button', { name: /^TV 1/ }).click()
await window2.getByRole('button', { name: 'Name this TV' }).click()
const names = await window2.getByLabel('Which TV is it?').locator('option').allInnerTexts()
check(!names.includes('Bedroom'), 'a name the other TV has is not offered')
await window2.getByLabel('Which TV is it?').selectOption({ label: 'Other' })
await window2.getByLabel('The TV’s name').fill('bedroom')
await window2.getByRole('button', { name: 'Save' }).click()
check(
  (await window2.getByRole('alert').innerText()).includes('has that name'),
  'two TVs in a room cannot have one name',
)
await window2.getByLabel('The TV’s name').fill('Study')
await page.screenshot({ path: `${SHOTS}/t4e-name-390.png` })
await window2.getByRole('button', { name: 'Save' }).click()
await window2.waitFor({ state: 'detached' })
check(
  staff.tvs.some((t) => t.name === 'Study'),
  'a TV gets a name of the hotel’s own',
)

// One off: the tile says so. Unpairing takes only the one picked.
staff.tvs[0].last_seen_at = new Date(Date.now() - 3 * 3600_000).toISOString()
await page.goto(`${site.base}/tvs/`)
await tile(102).getByText('2 TVs, 1 off').waitFor()
check(true, 'a room with one of two TVs off says so')
await tile(102).click()
await window2.getByRole('button', { name: /^Bedroom/ }).click()
await window2.getByRole('button', { name: 'Unpair TV' }).click()
check(await window2.getByText('Unpair Bedroom, Room 102?').isVisible(), 'unpairing names the TV')
await window2.getByRole('button', { name: 'Unpair TV' }).click()
await window2.waitFor({ state: 'detached' })
check(staff.tvs.length === 1 && staff.tvs[0].name === 'Study', 'unpairing one TV leaves the other')
// From the window: one more for this room.
staff.tvs = [
  made(ROOMS[1].id, 'A very long name for a TV here'),
  ...['Bedroom', 'Sitting room', 'Dining room', 'Study', 'Gym'].map((n) => made(ROOMS[1].id, n)),
]
await page.setViewportSize({ width: 320, height: 568 })
await choose('102 (6 TVs)')
const box6 = await window2.boundingBox()
check(
  !(await window2.getByRole('radio', { name: 'One more TV' }).count()) &&
    !(await window2.evaluate((w) => w.scrollWidth > w.clientWidth)) &&
    box6.y >= 0 &&
    box6.y + box6.height <= 568,
  'a room with 6 only offers to replace one, and it fits a small phone',
)
await page.screenshot({ path: `${SHOTS}/t4f-six-320.png` })
await window2.getByRole('button', { name: 'Cancel' }).click()
await page.setViewportSize({ width: 390, height: 844 })
staff.tvs = [made(ROOMS[1].id, 'Study')]
await page.goto(`${site.base}/tvs/`)
await tile(102).click()
await window2.getByRole('button', { name: 'Add another TV' }).click()
check(
  (await form.getByRole('button', { name: 'Pair with Room 102' }).count()) === 1,
  'Add another TV picks the room in the form',
)
await form.getByLabel('Code on the TV').fill('KMRTXH')
await press('Pair with Room 102')
check(
  (await window2.getByRole('radio', { name: 'One more TV' }).getAttribute('aria-checked')) ===
    'true',
  'and does not ask again whether it is one more',
)
await window2.getByRole('button', { name: 'Cancel' }).click()

// A colleague pairs a TV with the room while a wrong code is typed here: the
// wrong code is still said, never "Room 201 has its TV".
staff.tvs = []
await page.goto(`${site.base}/tvs/`)
await form.getByLabel('Code on the TV').fill('WRONGS')
await tile(201).click()
staff.tvs = [made(ROOMS[2].id)]
await press('Pair with Room 201')
await form.getByRole('alert').waitFor()
check(
  !(await form.getByText('has its TV').count()),
  'a wrong code is never called paired because a colleague paired one',
)

// ===== 2. Who may pair ======================================================
// Front desk pairs and names, from the menu icon, and never unpairs.
staff.role = 'front_desk'
staff.tvs = [made(ROOMS[1].id)]
await page.goto(`${site.base}/home/`)
await page.getByRole('button', { name: 'Menu', exact: true }).click()
await page.screenshot({ path: `${SHOTS}/t9-desk-menu-390.png` })
await page.getByRole('menuitem', { name: 'Pair a TV' }).click()
await page.waitForURL('**/tvs/')
await form.getByLabel('Code on the TV').fill('KMRTXH')
await tile(101).click()
await press('Pair with Room 101')
await form.getByText('Room 101 has its TV').waitFor()
check(staff.tvs.length === 2, 'front desk pairs a TV')
await tile(102).click()
check(
  (await window2.getByRole('button', { name: 'Name this TV' }).isVisible()) &&
    !(await window2.getByRole('button', { name: 'Unpair TV' }).count()),
  'front desk may name a TV, and is not offered Unpair',
)
await window2.getByRole('button', { name: 'Close' }).click()

// The kitchen may not pair: told who can, and no form.
staff.role = 'kitchen'
await page.goto(`${site.base}/tvs/?code=KMRTXH`)
await page.getByText('The front desk or an admin can pair it').waitFor()
check(
  !(await form.getByRole('button').count()),
  'the kitchen is told who can pair, and gets no form',
)
await page.screenshot({ path: `${SHOTS}/t9-not-yours-390.png` })
await page.getByRole('link', { name: 'Go to Home' }).click()
await page.waitForURL('**/home/')

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('tv-rooms')
