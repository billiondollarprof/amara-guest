// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/bill.mjs: a discount on the bill and the receipt, as front desk.
 *
 * Checks: Take a payment shows the bill first, and prints it before anything
 * is paid; a percent fills the amount and an amount the percent; the PIN is
 * asked (a wrong one gives nothing); the bill drops by the discount; another
 * replaces it; Remove takes it off with the PIN. The breakdown has no Receipt
 * and no discount button. After a payment the receipt opens by itself: the
 * room and every charge by its full name, the discount, the total, the
 * payments and what is left; the drop down picks the whole stay, the room, a
 * department or one payment; each shows only its own; Print sends the sheet
 * to the printer. Widths 320 and 390, nothing cut.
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

// The breakdown stays short: paying, printing and discounts live in one place.
for (const gone of ['Receipt', 'Give a discount', 'Change the discount'])
  check(
    (await win(page).getByRole('button', { name: gone }).count()) === 0,
    `no ${gone} button in the breakdown`,
  )

// ===== 1. Take a payment: the bill first, and it prints ======================
await win(page).getByRole('button', { name: 'Take a payment' }).click()
const bill = win(page).locator('article').first()
await bill.getByText('Powered by AmaraGuest').waitFor()
const before = await bill.innerText()
check(
  before.includes('Room, 2 nights') &&
    before.includes('Jollof rice with fried plantain') &&
    before.includes('Chapman') &&
    before.includes('₦260,000'),
  'the bill shows before paying, every line and the total',
)
check(
  await win(page)
    .getByRole('button', { name: 'Record payment' })
    .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
  'Record payment is in sight as soon as the bill opens',
)
await win(page).getByRole('button', { name: 'Print the bill' }).click()
check((await page.evaluate(() => window.__printed)) === 1, 'the bill prints before any payment')

// ===== 2. A discount: a percent or an amount, each fills the other ===========
const percent = win(page).getByLabel('Percent (%)')
const off = win(page)
  .getByRole('form', { name: 'Discount' })
  .getByLabel(/^Amount/)
const apply = win(page).getByRole('button', { name: 'Apply the discount' })
check((await apply.count()) === 0, 'nothing typed: nothing to apply')
await percent.fill('150')
const seen = (el) => {
  const at = el.getBoundingClientRect()
  const top = document.elementFromPoint(at.left + at.width / 2, at.top + at.height / 2)
  return el === top || el.contains(top)
}
check(await apply.evaluate(seen), 'Apply the discount comes into sight as it is typed')
await apply.click()
check(
  (await win(page).getByRole('alert').innerText()).includes('up to 100'),
  '150 percent is refused in words',
)
await off.fill('300,000')
await apply.click()
check(
  (await win(page).getByRole('alert').innerText()).includes('only ₦260,000'),
  'more than the bill is refused, saying what the bill is',
)
await off.fill('26000')
check((await percent.inputValue()) === '10', '26,000 typed reads as 10 percent')
await percent.fill('')
await percent.fill('10')
const record = win(page).getByRole('button', { name: 'Record payment' })
await record.click()
check(
  (await win(page).getByRole('alert').innerText()).includes('apply the discount first') &&
    (await win(page).getByRole('alert').evaluate(seen)),
  'a payment waits for a discount typed and not applied, and says so in sight',
)
check((await off.inputValue()).replace(/\D/g, '') === '26000', '10 percent typed reads as 26,000')
await apply.click()
check(
  (await asking(page).innerText()).includes('Take 10%, ₦26,000, off the bill?'),
  'it asks for the PIN, naming the percent and what it comes to',
)
await typePin(page, '1111')
await asking(page).getByText('That PIN is not right').waitFor()
check(!db.discounts, 'a wrong PIN gives nothing')
await typePin(page)
await bill.getByText('Discount, 10%').waitFor()
const given = await bill.innerText()
check(
  given.includes('− ₦26,000') && given.includes('₦234,000'),
  'the bill shows the discount, and what is still to pay drops to ₦234,000',
)
const pay = win(page)
  .getByRole('form', { name: 'Take a payment' })
  .getByLabel(/^Amount/)
check((await pay.inputValue()) === '234,000', 'the payment starts at what is left')
await page.screenshot({ path: `${SHOTS}/bd-1-discount-390.png`, fullPage: true })

// Another replaces it.
await off.fill('50,000')
await apply.click()
await typePin(page)
await bill.getByText('− ₦50,000').waitFor()
check(
  db.stays[0].discount_kind === 'amount' &&
    db.stays[0].discount_value === 5000000 &&
    db.stays[0].discount_note === null &&
    (await bill.innerText()).includes('₦210,000'),
  'an amount replaces the percent: ₦50,000 off leaves ₦210,000, and no name is asked',
)

// ===== 3. Paid: the receipt opens by itself ==================================
await win(page).getByRole('button', { name: 'Cash' }).click()
await win(page).getByRole('button', { name: 'Record payment' }).click()
await asking(page).getByRole('button', { name: 'Take it', exact: true }).click()
const receipt = asking(page)
await receipt.getByRole('heading', { name: 'Receipt', exact: true }).waitFor()
await receipt.getByText('Powered by AmaraGuest').first().waitFor()
const whole = await receipt.locator('article').first().innerText()
check(
  whole.includes('The Palm Court') &&
    whole.includes('Ada Test') &&
    whole.includes('Room, 2 nights') &&
    whole.includes('Jollof rice with fried plantain') &&
    whole.includes('₦15,000') &&
    whole.includes('Chapman') &&
    whole.includes('Discount') &&
    whole.includes('− ₦50,000') &&
    whole.includes('Total') &&
    whole.includes('₦210,000') &&
    whole.includes('Paid in full'),
  'the receipt opens by itself: the room, each thing by its full name, the discount, paid in full',
)
check(!whole.includes('+234'), 'no phone number on the receipt')
await page.screenshot({ path: `${SHOTS}/bd-2-receipt-390.png` })
const options = await receipt.getByLabel('Receipt for').locator('option').allInnerTexts()
check(
  options
    .join('|')
    .startsWith(
      'The whole stay|The room only|Kitchen only|Bar only|Jollof rice with fried plantain, ₦15,000|Chapman, ₦5,000|',
    ) && options.length === 7,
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
await receipt.getByLabel('Receipt for').selectOption({ index: 6 })
const paid = await receipt.locator('article').first().innerText()
check(
  /payment/i.test(paid) && paid.includes('Cash') && !paid.includes('Jollof'),
  'one payment gets its own receipt, with nothing else on it',
)
await receipt.getByRole('button', { name: 'Print' }).click()
check((await page.evaluate(() => window.__printed)) === 2, 'Print sends the sheet to the printer')
const printCopy = await page
  .locator('[data-receipt-print]')
  .first()
  .evaluate((el) => getComputedStyle(el).display)
check(printCopy === 'none', 'the printing copy stays out of sight on screen')
await receipt.getByRole('button', { name: 'Close' }).click()
check((await asking(page).count()) === 0, 'Close shuts the receipt')
check((await win(page).innerText()).includes('Paid in full'), 'and the guest’s bill says so')

// ===== 4. Take the discount off =============================================
await win(page).getByRole('button', { name: 'Take a payment' }).click()
await win(page).getByRole('button', { name: 'Remove the discount' }).click()
await typePin(page)
await bill
  .getByText(/^Discount/)
  .waitFor({ state: 'detached', timeout: 5000 })
  .catch(() => {})
check(
  db.stays[0].discount_kind === null &&
    (await bill.getByText(/^Discount/).count()) === 0 &&
    (await pay.inputValue()) === '50,000',
  'Remove takes the discount off with the PIN, and ₦50,000 is owed again',
)
await context.close()

// ===== 5. Narrow ============================================================
;({ context, page } = await open(320))
db.stays[0].discount_kind = 'percent'
db.stays[0].discount_value = 10
db.stays[0].discount_note = null
await page.goto(`${site.base}/in-house/?stay=s-ada`)
await win(page).getByRole('heading', { name: 'Ada Test' }).waitFor()
// A day set, with Change beside it: nothing cut on the smallest phone.
await win(page).getByRole('button', { name: 'Set the day they leave' }).click()
await win(page).getByLabel('They leave on').selectOption({ index: 3 })
const change = win(page).getByRole('button', { name: 'Change the day they leave' })
await change.waitFor()
check(
  await change.evaluate((b) => b.parentElement.scrollWidth <= b.parentElement.clientWidth),
  'the day they leave and Change fit at 320',
)
await win(page).getByRole('button', { name: 'Take a payment' }).click()
await win(page).getByText('Powered by AmaraGuest').first().waitFor()
const wide = await page.evaluate(() => document.documentElement.scrollWidth)
const sheet = await win(page).evaluate((w) => w.scrollWidth - w.clientWidth)
check(wide <= 320 && sheet <= 0, `nothing runs off a 320 wide screen (${wide}, ${sheet})`)
await page.screenshot({ path: `${SHOTS}/bd-3-pay-320.png` })
await context.close()

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('bill')
