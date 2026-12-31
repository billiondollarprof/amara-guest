// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/inventory.mjs: the bar's Inventory, as a made up hotel, The Palm
 * Court.
 *
 * Checks: what is low comes first; a drink opens on its sum; the list for the
 * store is filled with the usual level less what is there, a changed number
 * and a 0 are sent as typed, a double tap sends once; nothing is wider than
 * the screen from 320 to 1920.
 *
 * Usage: build web/, then: node scripts/screens/inventory.mjs [folder for shots]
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
// ===== 1. The bar's stock: last count, received, sold, wasted, usual =========
let n = 10
const drink = (section, name, unit, pack, size, start, received, sold, wasted, usual) => ({
  id: id(n++),
  section,
  name,
  unit,
  ...(unit === 'shot'
    ? { pack, pack_size: size }
    : { pack: unit, pack_size: 1, case_word: pack, case_size: size }),
  start,
  received,
  sold,
  wasted,
  usual,
  here: start + received - sold - wasted,
  counted_by: 'Tunde',
  counted_at: '2026-12-28T22:40:00Z',
})
const ITEMS = [
  drink('Beer and soft', 'Heineken', 'bottle', 'crate', 12, 48, 0, 38, 0, 48),
  drink('Beer and soft', 'Star', 'bottle', 'crate', 12, 60, 0, 21, 1, 60),
  drink('Beer and soft', 'Guinness', 'bottle', 'crate', 12, 30, 12, 9, 0, 36),
  drink('Beer and soft', 'Coca-Cola', 'bottle', 'crate', 24, 72, 0, 25, 0, 72),
  drink('Beer and soft', 'Maltina', 'can', 'carton', 24, 24, 0, 24, 0, 48),
  drink('Beer and soft', 'Table water', 'bottle', 'carton', 12, 96, 0, 31, 0, 96),
  drink('Spirits', 'Hennessy VS', 'shot', 'bottle', 25, 75, 0, 36, 0, 75),
]
const sent = []
async function supabase(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: 'bar', venue: VENUE }])
  if (path === '/rest/v1/rpc/inventory_list') return json(route, ITEMS)
  if (path === '/rest/v1/rpc/save_once') {
    sent.push(savedOnce(req))
    await new Promise((r) => setTimeout(r, 300))
    return json(route, true)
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
  await page.getByRole('heading', { name: /In the bar/ }).waitFor()
  await page.waitForTimeout(400)
  return { context, page }
}

// ===== 2. Used as the barman =================================================
let { context, page } = await open(390, 2)
const words = await page.getByRole('region', { name: 'Restock' }).innerText()
check(/2 running low/.test(words) && /Heineken, Maltina/.test(words), 'what is low comes first')
await page.screenshot({ path: `${SHOTS}/inv1-list-390.png`, fullPage: true })
await page.getByRole('button', { name: /Heineken/ }).click()
const sum = await page.getByRole('alertdialog').innerText()
check(/Sold\s+− 38/.test(sum) && /Should be left[\s\S]*10 bottles[\s\S]*10/.test(sum), 'its sum')
await page.screenshot({ path: `${SHOTS}/inv2-item-390.png` })
await page.getByRole('button', { name: 'Close' }).click()
await page.getByRole('button', { name: 'Restock', exact: true }).click()
const box = page.getByRole('alertdialog')
check((await box.getByLabel(/Heineken/).inputValue()) === '38', '48 less 10 is 38')
check(
  (await box.getByLabel(/Hennessy/).inputValue()) === '1',
  'spirits are asked for by the bottle',
)
check(/3 crates and 2 bottles/.test(await box.innerText()), 'in crates and bottles')
await page.screenshot({ path: `${SHOTS}/inv3-restock-390.png` })
await box.getByLabel(/Heineken/).fill('36')
await box.getByLabel(/Star/).fill('0')
await box.getByRole('button', { name: 'Send to the store' }).dblclick()
await page.getByRole('status').waitFor()
check(sent.length === 1, 'a double tap sends once')
const lines = sent[0].p_lines
check(
  lines.find((l) => l.item_id === ITEMS[0].id)?.amount === 36 &&
    !lines.some((l) => l.item_id === ITEMS[1].id),
  'the changed number is sent, and the 0 is left out',
)
await context.close()

// ===== 3. Every width ========================================================
for (const width of [320, 390, 768, 1280, 1920]) {
  const at = await open(width, 1, width < 600 ? 844 : 900)
  const over = await at.page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  const cut = await at.page.evaluate(
    () =>
      [...document.querySelectorAll('main button')].filter((b) => b.scrollWidth > b.clientWidth + 1)
        .length,
  )
  check(cut === 0, `no button's words are cut at ${width}`)
  const spilt = await at.page.evaluate(() => {
    const spills = []
    for (const b of document.querySelectorAll('main li button')) {
      const row = b.getBoundingClientRect()
      const list = b.closest('ul').parentElement.getBoundingClientRect()
      if (row.right > list.right + 1) spills.push(b.innerText.split('\n')[0])
      const [sold, state] = [b.querySelector('strong')?.previousSibling, b.querySelector('strong')]
      if (!state) continue
      const range = document.createRange()
      range.selectNode(sold)
      const gap = state.getBoundingClientRect().left - range.getBoundingClientRect().right
      if (gap < 6) spills.push(`${state.innerText} touches the number sold`)
    }
    return spills
  })
  check(spilt.length === 0, `every line keeps inside its card at ${width} (${spilt})`)
  check(over <= 0, `nothing wider than the screen at ${width}`)
  await at.page.screenshot({ path: `${SHOTS}/inv4-list-${width}.png`, fullPage: true })
  await at.context.close()
}
await browser.close()
site.close()
finish('inventory')
