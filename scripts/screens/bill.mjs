// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/bill.mjs: a discount on the bill and the receipt, as front desk.
 *
 * Checks: Give a discount asks the coupon's name and a percent or an amount,
 * then the PIN (a wrong PIN gives nothing); the bill shows the discount and
 * what is still to pay drops; Change replaces it; Remove takes it off with
 * the PIN. The receipt lists the room and every charge by its full name with
 * the amount, the discount, the total, the payments and what is left; the
 * drop down picks the whole stay, the room, a department or one payment; each
 * shows only its own; Print sends the sheet to the printer. Widths 320 and
 * 390, nothing cut.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/bill.mjs [folder for screenshots]
 */
import {
  SUPA,
  check,
  chromium,
  finish,
  serve,
  shotsFolder,
  signedIn,
  asking,
  typePin,
} from './lib.mjs'
import { db, supabase } from './in-house-db.mjs'

const SHOTS = shotsFolder()
const site = serve()

const browser = await chromium.launch()
const errors = []
async function open(width) {
  const context = await browser.newContext({ viewport: { width, height: 844 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    window.__printed = 0
    window.print = () => {
      window.__printed++
    }
  })
  return { context, page }
}
const win = (page) => page.getByRole('dialog')

// Ada: two nights at ₦120,000, a dinner and a drink on her bill.
db.charges.push(
  {
    id: 'c-a',
    stay_id: 's-ada',
    what: 'Jollof rice with fried plantain',
    area: 'kitchen',
    amount_minor: 1500000,
    added_at: new Date().toISOString(),
    archived_at: null,
  },
  {
    id: 'c-b',
    stay_id: 's-ada',
    what: 'Chapman',
    area: 'bar',
    amount_minor: 500000,
    added_at: new Date().toISOString(),
    archived_at: null,
  },
)
let { context, page } = await open(390)
await page.goto(`${site.base}/in-house/?stay=s-ada`)
await win(page).getByRole('heading', { name: 'Ada Test' }).waitFor()
check((await win(page).innerText()).includes('₦260,000'), 'Ada owes ₦260,000 before any discount')

// ===== 1. Give a discount ====================================================
await win(page).getByRole('button', { name: 'Give a discount' }).click()
await win(page).getByRole('button', { name: 'Give the discount' }).click()
check(
  (await win(page).getByRole('alert').innerText()).includes('name'),
  'no coupon name is refused',
)
await win(page).getByLabel('Coupon').fill('  Welcome   back ')
await win(page).getByLabel('Percent').fill('150')
await win(page).getByRole('button', { name: 'Give the discount' }).click()
check(
  (await win(page).getByRole('alert').innerText()).includes('1 to 100'),
  '150 percent is refused in words',
)
await win(page).getByLabel('Percent').fill('10')
await win(page).getByRole('button', { name: 'Give the discount' }).click()
check(
  (await asking(page).innerText()).includes('Welcome back, 10% off'),
  'it asks for the PIN, naming the coupon, tidied',
)
await typePin(page, '1111')
await asking(page).getByText('That PIN is not right').waitFor()
check(!db.discounts, 'a wrong PIN gives nothing')
await typePin(page)
await win(page).getByText('Welcome back, 10% off, given.').waitFor()
await win(page).getByText('₦234,000', { exact: true }).first().waitFor()
const given = await win(page).innerText()
check(
  given.includes('Discount') && given.includes('− ₦26,000') && given.includes('₦234,000'),
  'the bill shows the discount and what is still to pay drops to ₦234,000',
)
await page.screenshot({ path: `${SHOTS}/bd-1-discount-390.png`, fullPage: true })

// Change it to an amount.
await win(page).getByRole('button', { name: 'Change the discount' }).click()
await win(page).getByLabel('Coupon').fill('Loyalty')
await win(page).getByRole('button', { name: 'An amount' }).click()
await win(page)
  .getByLabel(/Amount/)
  .fill('50,000')
await win(page).getByRole('button', { name: 'Give the discount' }).click()
await typePin(page)
await win(page).getByText('Loyalty, ₦50,000 off, given.').waitFor()
await win(page).getByText('₦210,000', { exact: true }).first().waitFor()
check(
  db.stays[0].discount_kind === 'amount' &&
    db.stays[0].discount_value === 5000000 &&
    (await win(page).innerText()).includes('₦210,000'),
  'a new coupon replaces the old: ₦50,000 off leaves ₦210,000',
)

// ===== 2. The receipt ========================================================
await win(page).getByRole('button', { name: 'Receipt' }).first().click()
const receipt = asking(page)
await receipt.getByText('Powered by AmaraGuest').first().waitFor()
const whole = await receipt.locator('article').first().innerText()
check(
  whole.includes('The Palm Court') &&
    whole.includes('Ada Test') &&
    whole.includes('Room, 2 nights') &&
    whole.includes('Jollof rice with fried plantain') &&
    whole.includes('₦15,000') &&
    whole.includes('Chapman') &&
    whole.includes('Discount: Loyalty') &&
    whole.includes('− ₦50,000') &&
    whole.includes('Total') &&
    whole.includes('₦210,000'),
  'the whole stay lists the room and each thing by its full name, the discount and the total',
)
check(!whole.includes('+234'), 'no phone number on the receipt')
await page.screenshot({ path: `${SHOTS}/bd-2-receipt-390.png` })
const options = await receipt.getByLabel('Receipt for').locator('option').allInnerTexts()
check(
  options.join('|') ===
    'The whole stay|The room only|Kitchen only|Bar only|Jollof rice with fried plantain, ₦15,000|Chapman, ₦5,000',
  `the drop down offers only what there is (${options.join('|')})`,
)
await receipt.getByLabel('Receipt for').selectOption({ label: 'Bar only' })
const bar = await receipt.locator('article').first().innerText()
check(
  bar.includes('Chapman') &&
    !bar.includes('Jollof') &&
    !bar.includes('Room, ') &&
    !bar.includes('Discount'),
  'a department receipt holds only what it sold',
)
await receipt.getByLabel('Receipt for').selectOption({ label: 'Chapman, ₦5,000' })
const one = await receipt.locator('article').first().innerText()
check(one.includes('Chapman') && !one.includes('Jollof'), 'one thing gets its own receipt')
await receipt.getByLabel('Receipt for').selectOption({ label: 'The room only' })
check(
  (await receipt.locator('article').first().innerText()).includes('₦240,000'),
  'the room alone is ₦240,000',
)
await receipt.getByRole('button', { name: 'Print' }).click()
check((await page.evaluate(() => window.__printed)) === 1, 'Print sends the sheet to the printer')
const printCopy = await page
  .locator('[data-receipt-print]')
  .evaluate((el) => getComputedStyle(el).display)
check(printCopy === 'none', 'the printing copy stays out of sight on screen')
await receipt.getByRole('button', { name: 'Close' }).click()
check((await asking(page).count()) === 0, 'Close shuts the receipt')

// ===== 3. After a payment: one payment's receipt ============================
// The bill, or only what a department sold, each starting at its own amount.
await win(page).getByRole('button', { name: 'Take a payment' }).click()
await win(page).getByRole('button', { name: 'Kitchen only' }).click()
check(
  (await win(page)
    .getByLabel(/Amount/)
    .inputValue()) === '15000',
  'Kitchen only starts at what the kitchen is owed',
)
await win(page).getByRole('button', { name: 'The bill', exact: true }).click()
await win(page).getByRole('button', { name: 'Cash' }).click()
await win(page).getByRole('button', { name: 'Record payment' }).click()
await asking(page).getByRole('button', { name: 'Take it', exact: true }).click()
await win(page).getByText('Paid in full').waitFor()
await win(page).getByRole('status').getByRole('button', { name: 'Receipt' }).click()
check(
  (await asking(page).locator('article').first().innerText()).includes('Paid in full'),
  'after a payment, Receipt opens and says Paid in full',
)
await asking(page).getByLabel('Receipt for').selectOption({ index: 6 })
const pay = await asking(page).locator('article').first().innerText()
check(
  /payment/i.test(pay) && pay.includes('Cash') && !pay.includes('Jollof'),
  'one payment gets its own receipt, with nothing else on it',
)
await asking(page).getByRole('button', { name: 'Close' }).click()

// ===== 4. Take the discount off =============================================
await win(page).getByRole('button', { name: 'Take the discount off the bill' }).click()
await typePin(page)
await win(page).getByText('The discount is off the bill.').waitFor()
await win(page)
  .getByText('Discount', { exact: true })
  .waitFor({ state: 'detached', timeout: 5000 })
  .catch(() => {})
check(
  db.stays[0].discount_kind === null &&
    (await win(page).getByText('Discount', { exact: true }).count()) === 0,
  'Remove takes the discount off, with the PIN',
)
await context.close()

// ===== 5. Narrow ============================================================
;({ context, page } = await open(320))
db.stays[0].discount_kind = 'percent'
db.stays[0].discount_value = 10
db.stays[0].discount_note = 'A very long coupon name here'
await page.goto(`${site.base}/in-house/?stay=s-ada`)
await win(page).getByRole('heading', { name: 'Ada Test' }).waitFor()
await win(page).getByRole('button', { name: 'Receipt' }).first().click()
await asking(page).getByText('Powered by AmaraGuest').first().waitFor()
const wide = await page.evaluate(() => document.documentElement.scrollWidth)
check(wide <= 320, `nothing runs off a 320 wide screen (${wide})`)
await page.screenshot({ path: `${SHOTS}/bd-3-receipt-320.png` })
await context.close()

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('bill')
