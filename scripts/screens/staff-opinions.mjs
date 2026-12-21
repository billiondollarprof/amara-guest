// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/staff-opinions.mjs: Private Opinions, the staff screen (BUILD
 * 4.1b), as the people who use it, in a real browser.
 *
 * Checks: the menu has Private Opinions for the jobs that deal with guests,
 * and kitchen neither sees it nor reaches it by address; the five faces are
 * counted; unhappy ones nobody handled come first; each filter shows what
 * it says; a note is shown as text, never run; Mark handled marks once,
 * even on a double tap, and the card drops back; a plain supervisor sees
 * but cannot mark; a refusal reads in plain words; no phone number shows;
 * nothing slides sideways at 320; the empty state. Made up guests only.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/staff-opinions.mjs [folder for screenshots]
 */
import {
  asking,
  SUPA,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'
import { newHotel, rooms } from './hotel.mjs'

const SHOTS = shotsFolder()
const site = serve()
const hotel = newHotel()
const at = (h) => new Date(Date.now() - h * 3_600_000).toISOString()
const room = (i) => ({ number: rooms[i].number, name: null })
const fresh = () => [
  {
    id: 'o-happy',
    mood: 5,
    note: 'Lovely stay, thank you',
    created_at: at(1),
    attended_at: null,
    room: room(0),
    stay: { guest: { name: 'Ada Test' } },
  },
  {
    id: 'o-sad-old',
    mood: 1,
    note: 'The shower was cold for two days',
    created_at: at(30),
    attended_at: null,
    room: room(1),
    stay: { guest: { name: 'Bo Test 🌍' } },
  },
  {
    id: 'o-sad-new',
    mood: 2,
    note: '<img src=x onerror="window.__ran=1">',
    created_at: at(5),
    attended_at: null,
    room: room(2),
    stay: { guest: { name: 'Cy Test' } },
  },
  {
    id: 'o-handled',
    mood: 1,
    note: null,
    created_at: at(2),
    attended_at: at(1),
    room: room(3),
    stay: { guest: { name: 'Di Test' } },
  },
  {
    id: 'o-okay',
    mood: 3,
    note: null,
    created_at: at(50),
    attended_at: null,
    room: room(4),
    stay: null,
  },
]
const db = { opinions: fresh(), marks: 0, refuse: false, slow: 0 }
async function supabase(route) {
  const path = new URL(route.request().url()).pathname
  if (path === '/rest/v1/opinions') return json(route, db.opinions)
  if (path === '/rest/v1/rpc/opinion_attend') {
    db.marks++
    if (db.slow) await new Promise((r) => setTimeout(r, db.slow))
    if (db.refuse)
      return json(route, { code: '42501', message: 'You cannot mark this opinion' }, 403)
    const id = route.request().postDataJSON().p_opinion_id
    const o = db.opinions.find((x) => x.id === id)
    if (o && !o.attended_at) o.attended_at = new Date().toISOString()
    return json(route, o?.attended_at)
  }
  return hotel.answer(route)
}

const browser = await chromium.launch()
const errors = []
async function open(role, width = 390) {
  hotel.role = role
  const context = await browser.newContext({ viewport: { width, height: 844 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return { context, page }
}
const cards = (page) =>
  page.locator('section[aria-label="Private Opinions"] > ul:last-of-type > li')

// ===== 1. Front desk: the menu, the order, the filters ======================
let { context, page } = await open('front_desk')
await page.goto(`${site.base}/home/`)
await page.getByRole('button', { name: 'Menu', exact: true }).click()
const item = page.getByRole('menuitem', { name: 'Private Opinions' })
await item.waitFor({ timeout: 5000 }).catch(() => {})
check(await item.isVisible(), 'front desk finds Private Opinions behind the menu')
await item.click()
await page.getByRole('heading', { name: 'Private Opinions', level: 1 }).waitFor()
await cards(page).first().waitFor()
const faces = await page.getByRole('list', { name: 'How guests felt' }).innerText()
check(
  /😞\s*2\s*Disappointed/.test(faces) && /😍\s*1\s*Excellent/.test(faces),
  'the five faces are counted',
)
const order = await cards(page).evaluateAll((li) => li.map((l) => l.innerText.split('\n')[0]))
const first2 = await cards(page).evaluateAll((li) => li.slice(0, 2).map((l) => l.innerText))
check(
  first2[0].includes('Cy Test') && first2[1].includes('Bo Test'),
  `unhappy ones nobody handled come first, newest first (${order.length} cards)`,
)
check(
  (await cards(page).nth(2).innerText()).includes('Ada Test') &&
    (await cards(page).nth(3).innerText()).includes('Di Test'),
  'then the rest, newest first',
)
check(
  await page.evaluate(() => window.__ran === undefined),
  'a note that looks like code is shown as text, never run',
)
check((await cards(page).first().innerText()).includes('<img'), 'that note still reads as typed')
check(!(await page.locator('main').innerText()).match(/\+234|0803/), 'no phone number shows')
await page.screenshot({ path: `${SHOTS}/op-1-front-desk.png`, fullPage: true })

await page.getByRole('button', { name: /Needs attention/ }).click()
check((await cards(page).count()) === 2, 'Needs attention shows the two unhandled unhappy ones')
await page.getByRole('button', { name: 'Unhappy' }).click()
check((await cards(page).count()) === 3, 'Unhappy shows all three unhappy ones')
await page.getByRole('button', { name: 'With a note' }).click()
check((await cards(page).count()) === 3, 'With a note shows the three with a note')
await page.getByRole('button', { name: /^All/ }).click()

// ===== 2. Mark handled: asks first, then once, even on a double tap =========
await cards(page).first().getByRole('button', { name: 'Mark handled' }).click()
check(
  (await asking(page).innerText()).includes('Mark this opinion handled?'),
  'Mark handled asks first, in the middle',
)
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(db.marks === 0, 'Cancel marks nothing')
db.slow = 400
await cards(page).first().getByRole('button', { name: 'Mark handled' }).click()
const button = asking(page).getByRole('button', { name: 'Mark handled' })
await button.click()
await button.click({ force: true, timeout: 300 }).catch(() => {})
await page.waitForTimeout(700)
db.slow = 0
check(db.marks === 1, `a double tap marks once (${db.marks} calls)`)
check(
  (await cards(page).first().innerText()).includes('Bo Test'),
  'the handled one drops back; the next one needing attention is first',
)
check(
  (await page.getByRole('button', { name: /Needs attention/ }).innerText()).includes('(1)'),
  'the count needing attention goes down',
)
check(
  (await page.locator('li', { hasText: 'Cy Test' }).innerText()).includes('Handled'),
  'it says when it was handled',
)
await page.reload()
await cards(page).first().waitFor()
check(
  (await cards(page).first().innerText()).includes('Bo Test'),
  'after a refresh it is still handled',
)
db.refuse = true
await cards(page).first().getByRole('button', { name: 'Mark handled' }).click()
await asking(page).getByRole('button', { name: 'Mark handled' }).click()
await asking(page).getByRole('alert').waitFor()
const refusal = await asking(page).getByRole('alert').innerText()
check(
  refusal.includes('front desk and admin access'),
  `a refusal reads in plain words (${refusal})`,
)
db.refuse = false
await asking(page).getByRole('button', { name: 'Cancel' }).click()
await page.setViewportSize({ width: 320, height: 700 })
check(
  await page.evaluate(() => document.documentElement.scrollWidth <= 320),
  'nothing slides sideways at 320',
)
await page.screenshot({ path: `${SHOTS}/op-2-320.png`, fullPage: true })
await page.setViewportSize({ width: 1280, height: 900 })
await page.screenshot({ path: `${SHOTS}/op-3-desktop.png`, fullPage: true })
await context.close()

// ===== 3. A plain supervisor sees, and cannot mark ===========================
db.opinions = fresh()
;({ context, page } = await open('supervisor'))
await page.goto(`${site.base}/opinions/`)
await cards(page).first().waitFor()
check(
  (await page.getByRole('button', { name: 'Mark handled' }).count()) === 0 &&
    (await page.getByText('Needs attention', { exact: true }).count()) === 2,
  'a plain supervisor sees what needs attention but has no Mark handled',
)
await context.close()

// ===== 4. Kitchen neither sees it nor reaches it =============================
;({ context, page } = await open('kitchen'))
await page.goto(`${site.base}/home/`)
await page.getByRole('button', { name: 'Menu', exact: true }).click()
await page.getByRole('menu').waitFor()
check(
  (await page.getByRole('menuitem', { name: 'Details' }).count()) === 0,
  'kitchen has no Details in the menu',
)
check(
  (await page.getByRole('menuitem', { name: 'Private Opinions' }).count()) === 0,
  'kitchen has no Private Opinions in the menu',
)
await page.goto(`${site.base}/opinions/`)
await page.waitForURL(/\/home\/$/)
check(true, 'kitchen typing the address is sent Home')
await context.close()

// ===== 5. None yet ===========================================================
db.opinions = []
;({ context, page } = await open('admin'))
await page.goto(`${site.base}/opinions/`)
await page.getByText('No opinions yet.').waitFor()
check(
  (await page.getByText('After a guest’s first day, their TV invites them').count()) === 1,
  'with none yet, it says when they come',
)
await context.close()

check(errors.length === 0, `no page errors (${errors.join('; ')})`)
await browser.close()
site.close()
finish('staff opinions')
