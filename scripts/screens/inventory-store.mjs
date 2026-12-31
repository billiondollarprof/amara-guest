// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/inventory-store.mjs: the storekeeper receives stock, at a made up
 * hotel, The Palm Court.
 *
 * Checks: a new spirit suggests its shots from the label, the person can
 * change them, and what is sent is right for shots, bottles or both; wine in
 * glasses; beer is never asked about shots; a crate's size is asked once; the
 * bar's own shot is remembered; Add stays off while an answer is missing; a
 * double tap sends once; the window fits from 320 to 1920.
 *
 * Usage: build web/, then: node scripts/screens/inventory-store.mjs [folder for shots]
 */
import {
  check,
  chromium,
  finish,
  json,
  savedOnce,
  serve,
  shotsFolder,
  signedIn,
  SUPA,
  USER,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const VENUE = {
  id: id(700),
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  currency: 'NGN',
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  dial_numbers: [],
  booking_payment: 'none',
}
// ===== 1. The store: beer with its crate known, water without, gin in 30 ml shots
const item = (n, section, name, unit, pack, pack_size, start, sold, usual, more = {}) => ({
  id: id(n),
  section,
  name,
  unit,
  pack,
  pack_size,
  start,
  received: 0,
  sold,
  wasted: 0,
  usual,
  here: start - sold,
  counted_by: 'Ada',
  counted_at: '2026-12-28T17:00:00Z',
  ...more,
})
const BEER = item(10, 'Beer', 'Heineken', 'bottle', 'crate', 12, 480, 38, 480, {
  case_word: 'crate',
  case_size: 12,
})
const WATER = item(11, 'Soft drinks', 'Table water', 'bottle', 'bottle', 1, 240, 31, 240)
const GIN = item(12, 'Spirits', 'Gordon’s Gin', 'shot', 'bottle', 23, 230, 46, 230, {
  kind: 'spirit',
  pour_ml: 30,
})
let items = [BEER, WATER]
let refuse = false
const sent = []
async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: 'storekeeper', venue: VENUE }])
  if (path === '/rest/v1/rpc/inventory_list')
    return json(route, JSON.parse(req.postData()).p_place === 'store' ? items : [])
  if (path === '/rest/v1/rpc/save_once') {
    sent.push(savedOnce(req))
    await new Promise((r) => setTimeout(r, 300))
    if (refuse) return json(route, { message: 'just_received', code: 'P0001' }, 400)
    return json(route, true)
  }
  return json(route, [])
}
const browser = await chromium.launch()
async function open(width, height = 844, scale = 1) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
  })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  const page = await context.newPage()
  page.on('pageerror', (e) => check(false, e.message))
  await page.goto(`${site.base}/inventory/`)
  await page.getByRole('heading', { name: /In the store/ }).waitFor()
  await page.getByRole('button', { name: 'Receive stock' }).click()
  const box = page.getByRole('alertdialog')
  await box.waitFor()
  await page.waitForTimeout(250)
  return { context, page, box, add: box.getByRole('button', { name: 'Add to the store' }) }
}
const added = (page) => page.getByRole('region', { name: 'Receive' }).getByRole('status')
const pick = (box, words) => box.getByLabel('What came in?').selectOption({ label: words })
// A choice is a button, or a line of a drop down where the row is too narrow.
async function tap(box, question, name) {
  const list = box.locator('select').and(box.getByLabel(question))
  if (await list.count()) await list.selectOption({ label: name })
  else await box.getByRole('radio', { name, exact: true }).click()
}
async function fresh(box, name, kind) {
  await pick(box, '+ A new drink')
  await box.getByLabel('Its name').fill(name)
  await tap(box, 'What is it?', kind)
}

// ===== 2. A new cognac: suggested, changed, two cartons ======================
let at = await open(390, 844, 2)
let { box } = at
await fresh(box, 'Hennessy VS', 'Spirit')
check((await box.getByLabel('How did it come?').count()) === 0, 'the size comes before the count')
await box.getByLabel('Size on the label').selectOption({ label: '70 cl' })
const gives = box.getByLabel(/One bottle gives/)
check((await gives.inputValue()) === '28', '70 cl in 25 ml shots is 28')
await box.getByLabel('Your shot').selectOption({ label: '30 ml' })
check((await gives.inputValue()) === '23', 'a bigger shot changes the suggestion to 23')
await box.getByLabel('Your shot').selectOption({ label: '25 ml' })
await at.page.screenshot({ path: `${SHOTS}/store1-suggests-390.png` })
await gives.fill('0')
check((await box.getByLabel('How did it come?').count()) === 0, '0 shots is not an answer')
await gives.fill('26')
check(/We suggested 28/.test(await box.innerText()), 'the suggestion stays in sight')
await box.getByRole('radio', { name: 'Cartons' }).click()
await box.getByLabel('How many cartons?').fill('2')
check(await at.add.isDisabled(), 'no saving until the carton is known')
await box.getByLabel('Bottles in one carton?').fill('6')
check(/12 bottles\s+312 shots/.test(await box.innerText()), 'the total in both words')
await at.page.screenshot({ path: `${SHOTS}/store2-carton-390.png` })
await at.add.dblclick()
await added(at.page).waitFor()
check(sent.length === 1, 'a double tap sends once')
const s = sent[0]
check(s.p_amount === 312 && s.p_case_word === 'carton' && s.p_case_size === 6, 'the amount sent')
check(
  s.p_new.unit === 'shot' && s.p_new.pack_size === 26 && s.p_new.sells === 'both',
  'the drink is kept with its own shots',
)
check(
  /Hennessy VS: 12 bottles received/.test(await added(at.page).innerText()),
  'it says what was added',
)
await at.context.close()

// ===== 3. Wine, a bottle only drink, beer, and a typed size ==================
at = await open(390, 844, 2)
box = at.box
await fresh(box, 'House red', 'Wine')
await box.getByLabel('Size on the label').selectOption({ label: '75 cl' })
check(
  (await box.getByLabel(/One bottle gives/).inputValue()) === '5',
  'a 75 cl wine is 5 glasses of 150 ml',
)
await at.page.screenshot({ path: `${SHOTS}/store3-wine-390.png` })
await box.getByLabel('Size on the label').selectOption({ label: 'Other' })
await box.getByLabel('Size on the label, in cl').fill('50')
check((await box.getByLabel(/One bottle gives/).inputValue()) === '3', 'a typed 50 cl is 3 glasses')
await box.getByRole('radio', { name: 'Bottles' }).first().click()
check((await box.getByLabel('Your glass').count()) === 0, 'sold by the bottle: nothing on glasses')
await box.getByLabel('How many bottles?').fill('4')
await at.add.click()
await added(at.page).waitFor()
check(
  sent[1].p_amount === 4 && sent[1].p_new.unit === 'bottle',
  'whole bottles are kept as bottles',
)
await at.page.getByRole('button', { name: 'Receive stock' }).click()
await fresh(box, 'Malta', 'Beer or soft')
await box.getByRole('radio', { name: 'Can', exact: true }).click()
check(
  !/shot|glass/i.test(await box.innerText()),
  'beer and soft drinks are never asked about shots',
)
await box.getByLabel('How many cans?').fill('1')
check(/1 can$/m.test(await box.innerText()), 'one can, not one cans')
await box.getByRole('button', { name: 'Cancel' }).click()
check(sent.length === 2, 'Cancel sends nothing')

// ===== 4. Known drinks: a crate asked once, the bar's own shot remembered ====
await at.page.getByRole('button', { name: 'Receive stock' }).click()
await pick(box, 'Heineken')
await box.getByRole('radio', { name: 'Crates' }).click()
check((await box.getByLabel('Bottles in one crate?').count()) === 0, 'a known crate is not asked')
await box.getByLabel('How many crates?').fill('5')
check(/60 bottles/.test(await box.innerText()), '5 crates of 12 are 60 bottles')
await pick(box, 'Table water')
check((await box.getByLabel('How many bottles?').inputValue()) === '', 'another drink starts empty')
await box.getByRole('radio', { name: 'Cartons' }).click()
check((await box.getByLabel('Bottles in one carton?').count()) === 1, 'an unknown one is asked')
await at.context.close()
items = [BEER, WATER, GIN]
refuse = true
at = await open(390)
box = at.box
await fresh(box, 'Smirnoff', 'Spirit')
await box.getByLabel('Size on the label').selectOption({ label: '75 cl' })
check(
  (await box.getByLabel(/One bottle gives/).inputValue()) === '25',
  'the 30 ml shot of the last spirit is remembered',
)
await box.getByLabel('How many bottles?').fill('3')
await at.add.click()
await box.getByRole('alert').waitFor()
check(/a moment ago/.test(await box.getByRole('alert').innerText()), 'a refusal says why')
check((await box.getByLabel('How many bottles?').inputValue()) === '3', 'and keeps what was typed')
await at.context.close()

// ===== 5. Every width, with the longest form open ============================
await Promise.all(
  [320, 390, 768, 1280, 1920].map(async (width) => {
    const w = await open(width, width < 600 ? 740 : 900)
    if (width !== 390) await w.page.screenshot({ path: `${SHOTS}/store4-open-${width}.png` })
    await fresh(w.box, 'Hennessy VS', 'Spirit')
    await w.box.getByLabel('Size on the label').selectOption({ label: '70 cl' })
    await tap(w.box, 'How did it come?', 'Cartons')
    await w.box.getByLabel('How many cartons?').fill('12')
    await w.box.getByLabel('Bottles in one carton?').fill('12')
    const bad = await w.box.evaluate((b) => {
      const edge = b.getBoundingClientRect()
      const out = [...b.querySelectorAll('button, input, select, p, label, strong')].filter((e) => {
        const r = e.getBoundingClientRect()
        return r.width && (r.left < edge.left || r.right > edge.right + 0.5)
      })
      return { out: out.length, tall: edge.bottom > innerHeight || edge.top < 0 }
    })
    check(bad.out === 0 && !bad.tall, `the window fits at ${width} (${JSON.stringify(bad)})`)
    const pairs = await w.box.evaluate((b) =>
      [...b.querySelectorAll('[class*="pair"]')].map((p) =>
        [...p.querySelectorAll('input, select')].map((f) =>
          Math.round(f.getBoundingClientRect().top),
        ),
      ),
    )
    const covered = await w.box.evaluate((b) => {
      const [name, field] = [
        b.querySelector('label[for="new-pours"] span'),
        b.querySelector('#new-pours'),
      ]
      const words = document.createRange()
      words.selectNodeContents(name)
      return field.getBoundingClientRect().left - words.getBoundingClientRect().right
    })
    check(covered >= 6, `the number box stands clear of its words at ${width} (${covered})`)
    const twoLines = await w.box.evaluate((b) =>
      [...b.querySelectorAll('[class*="coming"] > *, [class*="gives"] span')]
        .filter((e) => e.getClientRects().length && e.offsetHeight > 36)
        .map((e) => e.innerText),
    )
    check(
      twoLines.length === 0,
      `the suggestion and the total keep to one line at ${width} (${twoLines})`,
    )
    check(
      pairs.every((tops) => new Set(tops).size === 1),
      `boxes side by side share a line at ${width} (${JSON.stringify(pairs)})`,
    )
    await w.add.scrollIntoViewIfNeeded()
    await w.page.screenshot({ path: `${SHOTS}/store5-full-${width}.png` })
    await w.context.close()
  }),
)
await browser.close()
site.close()
finish('inventory-store')
