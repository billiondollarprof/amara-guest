// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/inventory-count.mjs: counting the bar, as a made up hotel, The Palm
 * Court.
 *
 * Checks: every box starts empty; an empty box is not a 0 and a typed 0 is;
 * bottles and shots add up; the gaps are shown before saving and going back
 * keeps what was typed; a double tap saves once; a drink sold while counting is
 * asked for again and nothing else is lost; one drink can be counted by itself;
 * nothing spills from 320 to 1920.
 *
 * Usage: build web/, then: node scripts/screens/inventory-count.mjs [folder for shots]
 */
import { check, chromium, finish, json, serve, shotsFolder, signedIn, SUPA, USER } from './lib.mjs'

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
// ===== 1. The bar, in the shape inventory_list answers =======================
let n = 10
const drink = (section, name, unit, more, start, sold, usual) => ({
  id: id(n++),
  section,
  name,
  unit,
  pack: unit,
  pack_size: 1,
  case_word: null,
  case_size: null,
  start,
  received: 0,
  sold,
  wasted: 0,
  usual,
  here: start - sold,
  gap: 0,
  counted_by: 'Tunde',
  counted_at: '2026-12-28T22:40:00Z',
  ...more,
})
const crate = (size) => ({ case_word: 'crate', case_size: size })
const ITEMS = [
  drink('Beer and soft', 'Coca-Cola', 'bottle', crate(24), 72, 25, 72),
  drink('Beer and soft', 'Guinness', 'bottle', crate(12), 42, 9, 36),
  drink('Beer and soft', 'Heineken', 'bottle', crate(12), 48, 38, 48),
  drink('Beer and soft', 'Table water', 'bottle', {}, 96, 31, 96),
  drink('Spirits', 'Hennessy VS', 'shot', { pack: 'bottle', pack_size: 28 }, 84, 45, 84),
  drink(
    'Spirits',
    'Johnnie Walker Black Label 12 Years',
    'shot',
    { pack: 'bottle', pack_size: 28 },
    56,
    12,
    56,
  ),
  drink('Wine', 'Four Cousins Red', 'glass', { pack: 'bottle', pack_size: 5 }, 30, 14, 30),
]
let items = structuredClone(ITEMS)
let sent = []
async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: 'bar', venue: VENUE }])
  if (path === '/rest/v1/rpc/inventory_list') return json(route, items)
  if (path === '/rest/v1/rpc/inventory_count') {
    const body = JSON.parse(req.postData())
    sent.push(body)
    await new Promise((r) => setTimeout(r, 300))
    // As the database does: a number that has moved since is refused.
    if (body.p_lines.some((l) => items.find((i) => i.id === l.item_id).here !== l.seen))
      return route.fulfill({
        status: 400,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({ code: '40001', message: 'moved' }),
      })
    return json(route, 1)
  }
  return json(route, [])
}
const browser = await chromium.launch()
async function open(width, scale = 1, height = 844) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
  })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  const page = await context.newPage()
  page.on('pageerror', (e) => check(false, e.message))
  await page.goto(`${site.base}/inventory/`)
  await page.getByRole('button', { name: 'Count', exact: true }).click()
  const count = page.getByRole('region', { name: 'Count' })
  await count.waitFor()
  await page.waitForTimeout(300)
  return { context, page, count, type: (name, v) => count.getByLabel(name).fill(v) }
}
const boxes = (page) => page.getByRole('alertdialog')

// ===== 2. Counted as the barman ==============================================
const at = await open(390, 2)
const { page, count, type } = at
check(
  (await count.locator('input').evaluateAll((all) => all.every((b) => b.value === ''))) &&
    (await count.getByRole('button', { name: 'Check' }).isDisabled()),
  'every box starts empty, and nothing can be saved yet',
)
await page.screenshot({ path: `${SHOTS}/count0-empty-390.png`, fullPage: true })
await type('Coca-Cola, crates', '1')
await type('Coca-Cola, bottles', '23')
await type('Guinness, crates', '2')
await type('Guinness, bottles', '9')
await type('Heineken, bottles', '8x')
check((await count.getByLabel('Heineken, bottles').inputValue()) === '8', 'only digits go in')
await type('Table water, bottles', '65')
await type('Hennessy VS, bottles', '1')
await type('Hennessy VS, shots', '8')
check(/5 of 7 counted/.test(await count.innerText()), 'it says how far the count has got')
await page.setViewportSize({ width: 390, height: 1290 })
await page.waitForTimeout(200)
await page.screenshot({ path: `${SHOTS}/count1-list-390.png` })
await page.setViewportSize({ width: 390, height: 844 })
await count.getByRole('button', { name: 'Check' }).click()
const words = await boxes(page).innerText()
check(
  /2 drinks are not as expected/.test(words) && /The other 3 are as expected/.test(words),
  'what is not as expected leads',
)
check(/Heineken[\s\S]*Should be 10 bottles[\s\S]*Counted 8 bottles/.test(words), 'a gap')
check(/Hennessy VS[\s\S]*About 3 shots short/.test(words), 'what is poured says about')
check(
  /2 bottles short/.test(words) &&
    /Not counted: Johnnie Walker Black Label 12 Years, Four Cousins Red\./.test(words),
  'it names what was left out',
)
await page.screenshot({ path: `${SHOTS}/count2-check-390.png` })
await page.getByRole('button', { name: 'Go back' }).click()
check(sent.length === 0, 'going back saves nothing')
check((await count.getByLabel('Heineken, bottles').inputValue()) === '8', 'and keeps the numbers')

// A Heineken is sold while they count: only that one is asked for again.
items.find((i) => i.name === 'Heineken').here = 9
await count.getByRole('button', { name: 'Check' }).click()
await page.getByRole('button', { name: 'Save the count' }).click()
await count.getByText('Count this again').waitFor()
check(
  (await count.getByText('Count this again').count()) === 1 &&
    /Heineken was sold or came in while you were counting\. Count it again\./.test(
      await count.innerText(),
    ) &&
    (await count.getByLabel('Hennessy VS, shots').inputValue()) === '8' &&
    (await count.getByLabel('Heineken, bottles').inputValue()) === '',
  'a drink sold meanwhile is counted again, and the rest is kept',
)
await page.screenshot({ path: `${SHOTS}/count3-moved-390.png`, fullPage: true })
await type('Heineken, bottles', '0')
sent = []
await count.getByRole('button', { name: 'Check' }).click()
await page.getByRole('button', { name: 'Save the count' }).dblclick()
await page.getByText('Count saved: 5 drinks, 2 not as expected.').waitFor()
const lines = sent[0].p_lines
const line = (name) => lines.find((l) => l.item_id === ITEMS.find((i) => i.name === name).id)
check(sent.length === 1 && sent[0].p_place === 'bar', 'a double tap saves once')
check(
  line('Hennessy VS').counted === 36 && line('Guinness').counted === 33,
  'packs and loose add up',
)
check(line('Heineken').counted === 0 && line('Heineken').seen === 9, 'a typed 0 is a count')
check(lines.length === 5, 'an empty box is not a 0')

// One drink by itself, from its own window.
await page.getByRole('button', { name: /Table water/ }).click()
check(/Counted by Tunde 28 Dec at 23:40\./.test(await boxes(page).innerText()), 'who and when')
await page.getByRole('button', { name: 'Count it now' }).click()
check((await count.locator('input').count()) === 1, 'one drink is counted by itself')
await type('Table water, bottles', '65')
await count.getByRole('button', { name: 'Check' }).click()
check(/All as expected/.test(await boxes(page).innerText()), 'nothing missing says so')
await page.keyboard.press('Escape')
// Leaving for an order and coming back keeps the count; Cancel asks first.
await page.getByRole('link', { name: 'Requests' }).first().click()
await page.waitForURL('**/requests/**')
await page.getByRole('link', { name: 'Inventory' }).first().click()
await page.getByRole('button', { name: 'Count', exact: true }).click()
check(
  (await count.getByLabel('Table water, bottles').inputValue()) === '65',
  'a count left halfway is still there',
)
check(/1 of 7/.test(await count.innerText()), 'and what was saved is not')
await count.getByRole('button', { name: 'Cancel' }).click()
await page.getByRole('button', { name: 'Keep counting' }).click()
check(
  (await count.getByLabel('Table water, bottles').inputValue()) === '65',
  'keep counting keeps it',
)
await count.getByRole('button', { name: 'Cancel' }).click()
await page.getByRole('button', { name: 'Stop and clear' }).click()
await page.getByRole('button', { name: 'Count', exact: true }).click()
check(
  await count.locator('input').evaluateAll((all) => all.every((b) => b.value === '')),
  'stop clears it',
)
await count.getByRole('button', { name: 'Cancel' }).click()
await page.getByRole('heading', { name: /In the bar/ }).waitFor()
await at.context.close()

// ===== 3. Every width ========================================================
items = structuredClone(ITEMS)
for (const width of [320, 390, 768, 1280, 1920]) {
  const w = await open(width, 1, width < 600 ? 700 : 900)
  await w.type('Heineken, crates', '0')
  await w.type('Heineken, bottles', '8')
  await w.type('Hennessy VS, bottles', '1')
  await w.type('Johnnie Walker Black Label 12 Years, bottles', '9999')
  const bad = await w.page.evaluate(() => {
    const out = []
    const root = document.documentElement
    if (root.scrollWidth > root.clientWidth) out.push('wider than the screen')
    const main = document.querySelector('section[aria-label=Count]')
    const edge = main.getBoundingClientRect()
    const columns = new Set()
    for (const i of main.querySelectorAll('input')) {
      const r = i.getBoundingClientRect()
      columns.add(Math.round(r.left))
      if (r.right > edge.right - 8) out.push('a box spills')
      if (i.scrollWidth > i.clientWidth + 1) out.push('a number is cut')
    }
    const most = innerWidth >= 900 ? 4 : 2
    if (columns.size > most) out.push(`boxes stand in ${columns.size} columns`)
    return out
  })
  check(bad.length === 0, `the list holds at ${width} (${bad})`)
  await w.page.screenshot({ path: `${SHOTS}/count4-list-${width}.png`, fullPage: true })
  await w.count.getByRole('button', { name: 'Check' }).click()
  const fits = await boxes(w.page).evaluate(
    (b) =>
      b.scrollWidth <= b.clientWidth + 1 &&
      b.getBoundingClientRect().bottom <= innerHeight &&
      b.scrollHeight <= b.clientHeight + 1,
  )
  const over = await boxes(w.page)
    .locator('li')
    .evaluateAll((all) =>
      all.some((li) => {
        const [a, b] = [...li.querySelectorAll('strong')]
        const [x, y] = [a.getBoundingClientRect(), b.getBoundingClientRect()]
        const cut = a.scrollWidth > a.clientWidth + 1
        return cut || (y.top < x.bottom - 1 && y.left < x.right + 4)
      }),
    )
  check(!over, `no name runs into its gap at ${width}`)
  check(fits, `the window is whole at ${width}`)
  await w.page.screenshot({ path: `${SHOTS}/count5-check-${width}.png` })
  await w.context.close()
}
await browser.close()
site.close()
finish('inventory-count')
