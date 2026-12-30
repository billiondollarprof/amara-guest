// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/areas.mjs: TVs in the hotel's areas, on the staff side. Rooms and
 * Areas are two parts of TVs; the usual areas are there from the start and get
 * their row with their first TV; admin adds one with its own name and takes it
 * off again; front desk pairs and adds nothing; no words about rooms or guests
 * on an area; and the check in never offers an area as a room.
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
import { staff, supabase } from './tvs-db.mjs'

const SHOTS = shotsFolder()
const site = serve()
const browser = await chromium.launch()
const errors = []
async function open(path, width = 390, height = 844) {
  const context = await browser.newContext({ viewport: { width, height } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  await context.route(`${site.base}/api/tv/nudge`, (route) => json(route, { ok: true }))
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${site.base}${path}`)
  return { context, page }
}
const spill = (page) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)

// ===== 1. The two parts, and pairing one of the usual areas ==================
let { context, page } = await open('/tvs/?code=KMRTXH')
const form = () => page.getByRole('form', { name: 'Pair a TV' })
const list = () => page.getByRole('region', { name: 'Your TVs' })
const tile = (n) => list().getByRole('button', { name: new RegExp(`^${n}\\b`) })
await tile('101').waitFor()
check((await tile('Gym').count()) === 0, 'Rooms shows no areas')
await page.getByRole('tab', { name: 'Areas' }).click()
await tile('Gym').waitFor()
const words = await list().innerText()
check(
  ['Restaurant', 'Bar', 'Gym', 'Cinema', 'Lobby', 'Adverts'].every((w) => words.includes(w)) &&
    !words.includes('101'),
  'Areas shows the usual six, and no rooms',
)
check((await tile('Restaurant').innerText()).includes('Menu'), 'a tile says what its TVs show')
await page.screenshot({ path: `${SHOTS}/ar1-areas-390.png`, fullPage: true })
await tile('Gym').click()
await form().getByRole('button', { name: 'Pair with Gym' }).click()
await form()
  .getByText(/Gym has its TV/)
  .waitFor()
check(
  staff.wanted.p_area === 'gym' && staff.wanted.p_name === null,
  'the first TV makes the area’s row, with no name asked',
)
check(staff.sent.p_room_id === staff.areas[0].id, 'and the TV goes to that row')
await tile('Gym').getByText('On').waitFor()

// One more TV in it: no name asked for.
await page.goto(`${site.base}/tvs/?code=KMRTXH`)
await page.getByRole('tab', { name: 'Areas' }).click()
await form().getByLabel('Which area is the TV in?').selectOption({ label: 'Gym (has a TV)' })
await form().getByRole('button', { name: 'Pair with Gym' }).click()
await asking(page).getByRole('radio', { name: 'One more TV' }).click()
check(!(await asking(page).getByLabel('Which TV is it?').count()), 'its TVs number themselves')
await asking(page).getByRole('button', { name: 'Pair the TV' }).click()
await tile('Gym').getByText('2 TVs').waitFor()
check(staff.sent.p_name === null && staff.tvs.length === 2, 'a second TV in the gym needs no name')

// The window of an area's TVs.
await tile('Gym').click()
const two = await asking(page).innerText()
check(two.includes('TV 1') && two.includes('TV 2'), 'they read TV 1 and TV 2')
await asking(page).getByRole('button', { name: /^TV 2/ }).click()
check(
  !/room|guest|name this/i.test(await asking(page).innerText()),
  'no words about rooms or guests',
)
await page.screenshot({ path: `${SHOTS}/ar2-gym-390.png` })
await page.keyboard.press('Escape')

// ===== 2. An area with its own name ==========================================
await list().getByRole('button', { name: 'Add an area' }).click()
await asking(page).getByRole('button', { name: 'Add the area' }).click()
check(
  (await asking(page).getByRole('alert').innerText()).includes('type its name'),
  'a name is needed',
)
await asking(page).getByLabel('Its name').fill('Pool bar')
await asking(page).getByRole('button', { name: 'Add the area' }).click()
check(
  (await asking(page).getByRole('alert').innerText()).includes('pick what'),
  'and what it shows',
)
await asking(page).getByLabel('What its TVs show').selectOption({ label: 'The drinks' })
await page.screenshot({ path: `${SHOTS}/ar3-add-390.png` })
await asking(page).getByRole('button', { name: 'Add the area' }).click()
await asking(page).waitFor({ state: 'detached' })
await tile('Pool bar').waitFor()
check(
  staff.wanted.p_area === 'bar' && staff.wanted.p_name === 'Pool bar',
  'it is added, showing the drinks',
)
await list().getByRole('button', { name: 'Add an area' }).click()
await asking(page).getByLabel('Its name').fill('Pool bar')
await asking(page).getByLabel('What its TVs show').selectOption({ label: 'The menu' })
await asking(page).getByRole('button', { name: 'Add the area' }).click()
await asking(page).getByText('has that name already').waitFor()
check(true, 'a name twice is refused in plain words')
await asking(page).getByRole('button', { name: 'Cancel' }).click()

// Taken off: only one of its own, and it asks first.
check(!(await page.getByRole('button', { name: 'Remove Gym' }).count()), 'a usual area stays')
await form().getByLabel('Which area is the TV in?').selectOption({ label: 'Pool bar' })
await form().getByRole('button', { name: 'Remove Pool bar' }).click()
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!staff.areas[1].archived_at, 'Cancel keeps it')
await form().getByRole('button', { name: 'Remove Pool bar' }).click()
await asking(page).getByRole('button', { name: 'Remove', exact: true }).click()
await tile('Pool bar').waitFor({ state: 'detached' })
check(Boolean(staff.areas[1].archived_at), 'Remove takes it off')
await page.goto(`${site.base}/removed/`)
await page.getByText('Pool bar').waitFor()
check(true, 'and Removed has it')
await context.close()

// ===== 3. Nobody checks in to the gym ========================================
;({ context, page } = await open('/check-ins/?tab=book'))
await page.waitForTimeout(1500)
const offered = await page.locator('main').innerText()
const options = await page.locator('option').allInnerTexts()
check(
  !offered.includes('Gym') && !options.some((o) => o.includes('Gym')),
  'Check-Ins never offers an area',
)
await context.close()

// ===== 4. Front desk ==========================================================
staff.role = 'front_desk'
;({ context, page } = await open('/tvs/'))
await page.getByRole('tab', { name: 'Areas' }).click()
await tile('Gym').waitFor()
check(
  !(await list().getByRole('button', { name: 'Add an area' }).count()),
  'front desk pairs, and adds no area',
)
await context.close()
staff.role = 'admin'

// ===== 5. Every width =========================================================
for (const width of [320, 768, 1280]) {
  ;({ context, page } = await open('/tvs/', width, 900))
  await page.getByRole('tab', { name: 'Areas' }).click()
  await tile('Gym').waitFor()
  check((await spill(page)) <= 0, `nothing spills sideways at ${width}`)
  await page.screenshot({ path: `${SHOTS}/ar4-areas-${width}.png`, fullPage: true })
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('areas')
