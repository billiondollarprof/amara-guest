// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/in-house.mjs: use In house in a real browser as front desk, with
 * a stand-in Supabase (in-house-db.mjs) that takes payments the way
 * record_payment does.
 *
 * Checks: Home's In house card opens In house and one guest; the list shows
 * each guest's room, due out and what they owe; search by name, room and
 * phone; a guest's window shows phone, check in, due out and the bill;
 * changing the checkout; taking a payment for the room (amount starts at
 * what is owed) and for an extra; a double tap takes one payment; a
 * repeat within 3 minutes is refused in plain words; no amount or no
 * method is refused; Cancel takes nothing; a refresh keeps it; a guest
 * with no price says where to set it; putting what a guest took on the
 * bill (picked, priced, asked first, once for a double tap, Cancel sends
 * nothing); check out shows the whole bill and waits while anything is owed,
 * for front desk; paying from there comes back to it; once paid, it checks out in the middle with the PIN (Cancel and a wrong PIN
 * send nothing); admin access lets a guest leave owing, with the PIN, and
 * takes a charge off with the PIN; widths 320 to 1920.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/in-house.mjs [folder for screenshots]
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
  wrappedMoney,
  wrappedText,
} from './lib.mjs'
import { db, supabase } from './in-house-db.mjs'

const SHOTS = shotsFolder()
const site = serve()

// ===== 2. As front desk ======================================================
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
await signedIn(context, site.base)
await context.route(`${SUPA}/**`, supabase)
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
const win = () => page.getByRole('dialog')
const list = () => page.locator('section[aria-label="Guests in house"] ul')
const row = (name) => list().getByRole('button', { name: new RegExp(name) })

// Home's card opens one guest straight away.
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: /Chi Test/ }).click()
await win().getByRole('heading', { name: 'Chi Test' }).waitFor()
check(page.url().includes('/in-house/?stay=s-chi'), 'a guest on Home opens their stay on In house')
await win().getByRole('button', { name: 'Close' }).click()
check(!page.url().includes('?stay'), 'closing the window tidies the address')
await page.goto(`${site.base}/home/`)
await page.getByRole('link', { name: 'See all' }).first().click()
await page.getByRole('heading', { level: 1, name: 'In house' }).waitFor()
check(true, 'See all on Home opens In house')

// The list.
const listText = await list().innerText()
check(
  listText.indexOf('101') < listText.indexOf('102') &&
    listText.indexOf('102') < listText.indexOf('201'),
  'guests are in room order',
)
check(
  (await row('Ada Test').innerText()).includes('₦240,000 to pay') &&
    (await row('Bo Test').innerText()).includes('No price yet'),
  'each guest shows what they owe, or that there is no price',
)
check(
  (await row('Ada Test').innerText()).includes('Checkout day not set'),
  'a guest with no checkout day says so',
)
await shot('h1-in-house')

// Search by name, room and phone.
const search = page.getByLabel('Find a guest')
await search.fill('chi')
check((await list().getByRole('button').count()) === 1, 'search finds by name')
await search.fill('102')
check(
  (await row('Bo Test').count()) === 1 && (await list().getByRole('button').count()) === 1,
  'search finds by room',
)
await search.fill('0803 000 0001')
check(
  (await row('Ada Test').count()) === 1 && (await list().getByRole('button').count()) === 1,
  'search finds by phone',
)
await search.fill('nobody here')
check(await page.getByText('Nobody in house matches').isVisible(), 'a search with no match says so')
await search.fill('')

// Ada's stay.
await row('Ada Test').click()
const facts = await win().innerText()
check(
  facts.includes('+2348030000001') && facts.includes('101, Suite') && facts.includes('Not set yet'),
  'the window shows phone, room and type, and no due out yet',
)
check(
  facts.includes('2 nights so far') && facts.includes('₦120,000 a night'),
  'with no checkout day, the nights so far, and the price a night whole',
)
// Change the checkout to 3 nights.
check(
  (await win().getByLabel('They leave on').count()) === 0,
  'the days stay away until Set is pressed',
)
await win().getByRole('button', { name: 'Set the day they leave' }).click()
const leaveOn = win().getByLabel('They leave on')
const three = (await leaveOn.locator('option').allInnerTexts()).find((t) =>
  t.endsWith(', 3 nights'),
)
check(!!three, 'each day says how many nights it makes')
await leaveOn.selectOption({ label: three })
await win()
  .getByText(/^Leaving .+\.$/)
  .waitFor()
check(db.stays[0].expected_checkout !== null, 'the checkout is changed from the drop down')
await win().locator('dt').getByText('3 nights', { exact: true }).waitFor()
check((await win().innerText()).includes('₦360,000'), 'the bill follows the new checkout')

// Take a payment: nothing picked is refused; Cancel takes nothing.
await win().getByRole('button', { name: 'Take a payment' }).click()
check(
  (await win()
    .getByLabel(/Amount/)
    .last()
    .inputValue()) === '360,000',
  'the amount starts at what is still to pay',
)
await win().getByRole('button', { name: 'Record payment' }).click()
check(
  (await win().getByRole('alert').innerText()).includes('how it was paid'),
  'no method is refused',
)
await win()
  .getByLabel(/Amount/)
  .last()
  .fill('')
await win().getByRole('button', { name: 'Cash' }).click()
await win().getByRole('button', { name: 'Record payment' }).click()
check((await win().getByRole('alert').innerText()).includes('how much'), 'no amount is refused')
await win().getByRole('button', { name: 'Cancel' }).click()
check(db.calls === 0, 'Cancel and refusals send nothing')

// A double tap takes one payment.
await win().getByRole('button', { name: 'Take a payment' }).click()
await win()
  .getByLabel(/Amount/)
  .last()
  .fill('120,000')
await win().getByRole('button', { name: 'Transfer' }).click()
db.slow = 400
await win().getByRole('button', { name: 'Record payment' }).click()
// It asks first, in the middle; Cancel there takes nothing.
check(
  (await asking(page).innerText()).includes('Take ₦120,000 by transfer?'),
  'a payment asks "Take ₦120,000 by transfer?" first',
)
await shot('h1b-take-payment-ask')
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(db.calls === 0, 'Cancel on "Take it?" takes nothing')
await win().getByRole('button', { name: 'Record payment' }).click()
const pay = asking(page).getByRole('button', { name: 'Take it', exact: true })
await pay.click()
await pay.click({ force: true, timeout: 300 }).catch(() => {})
await asking(page).getByText('₦120,000 by transfer recorded.').waitFor()
db.slow = 0
check(true, 'the receipt opens by itself, saying the payment is recorded')
await asking(page).getByRole('button', { name: 'Close' }).click()
await win().getByText('₦120,000 by transfer recorded.').waitFor()
check(
  db.payments.length === 1 && db.calls === 1,
  `a double tap takes one payment (${db.calls} calls)`,
)
await win().getByText('₦240,000', { exact: true }).waitFor()
check(true, 'still to pay drops by the payment')

// The same amount again within 3 minutes is refused in plain words.
await win().getByRole('button', { name: 'Take a payment' }).click()
await win()
  .getByLabel(/Amount/)
  .last()
  .fill('120000')
await win().getByRole('button', { name: 'Cash' }).click()
await win().getByRole('button', { name: 'Record payment' }).click()
await asking(page).getByRole('button', { name: 'Take it', exact: true }).click()
check(
  (await asking(page).getByRole('alert').innerText()).includes('recorded a moment ago'),
  'a repeat within 3 minutes is refused in plain words',
)
await asking(page).getByRole('button', { name: 'Cancel' }).click()
await win().getByRole('button', { name: 'Cancel' }).click()

// An extra paid on the spot before 2026-12-23 still shows, and does not
// reduce the room. New ones go on the bill first (Anthony, 2026-12-23).
await win().getByRole('button', { name: 'Take a payment' }).click()
check(
  (await win().getByRole('button', { name: 'An extra' }).count()) === 0,
  'a payment is for the bill: no extra on the side',
)
await win().getByRole('button', { name: 'Cancel' }).click()
db.payments.push({
  id: 'p-extra',
  stay_id: db.stays[0].id,
  amount_minor: 500000,
  method: 'pos',
  purpose: 'extra',
  note: 'Laundry',
  taken_at: new Date().toISOString(),
  archived_at: null,
})
await page.reload()
await list().waitFor()
await row('Ada Test').click()
await win().getByText('Extras paid on the spot').waitFor()
const bill = await win().innerText()
check(
  bill.includes('Extras paid') && bill.includes('₦125,000') && bill.includes('₦240,000'),
  'an extra is collected but does not reduce the room',
)
// Put what Ada took on the bill: picked, priced, asked first, once.
const putOn = win().getByRole('button', { name: 'Put on the bill' })
await win().getByRole('button', { name: 'Add to the bill' }).click()
await putOn.click()
check(
  (await win().getByRole('alert').innerText()).includes('what it was'),
  'nothing picked is refused',
)
await win().getByLabel('What it was').selectOption('Dinner')
await putOn.click()
check((await win().getByRole('alert').innerText()).includes('price'), 'no price is refused')
await win().getByRole('button', { name: 'Cancel' }).click()
check(!db.chargeCalls, 'Cancel and refusals put nothing on the bill')
await win().getByRole('button', { name: 'Add to the bill' }).click()
await win().getByLabel('From').selectOption('bar')
const barSells = await win().getByLabel('What it was').innerText()
check(
  barSells.includes('Minibar') && !barSells.includes('Dinner'),
  'each area offers what it usually sells',
)
await win().getByLabel('From').selectOption('kitchen')
await win().getByLabel('What it was', { exact: true }).selectOption('other')
await win().getByLabel('Type what it was').fill('  Pepper   soup ')
await win().getByLabel(/Price/).fill('15,000')
await putOn.click()
check(
  (await asking(page).innerText()).includes('Add Pepper soup, ₦15,000?'),
  'it asks "Add Pepper soup, ₦15,000?" first, tidied',
)
await shot('h2b-add-to-bill-ask')
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!db.chargeCalls, 'Cancel on "Add it?" puts nothing on')
await putOn.click()
db.slow = 400
const addIt = asking(page).getByRole('button', { name: 'Add it', exact: true })
await addIt.click()
await addIt.click({ force: true, timeout: 300 }).catch(() => {})
await win().getByText('Pepper soup, ₦15,000 added to the bill.').waitFor()
db.slow = 0
check(db.chargeCalls === 1 && db.charges[0].area === 'kitchen', 'a double tap adds it once')
await win().getByText('₦255,000', { exact: true }).waitFor()
const withSoup = await win().innerText()
check(
  withSoup.includes('Pepper soup') && withSoup.includes('Kitchen'),
  'the bill shows the line, where it came from, and still to pay goes up by it',
)
check(
  (await win()
    .getByRole('button', { name: /Take Pepper soup off/ })
    .count()) === 0,
  'front desk cannot take a charge off',
)
await shot('h2-guest-window')

// Two things in one go: Add another keeps the form open; one can be dropped.
await win().getByRole('button', { name: 'Add to the bill' }).click()
for (const [what, price] of [
  ['Laundry', '8000'],
  ['Pressing', '2000'],
  ['Laundry', '8000'],
]) {
  await win().getByLabel('From').selectOption('laundry')
  await win().getByLabel('What it was').selectOption(what)
  await win().getByLabel(/Price/).fill(price)
  await win().getByRole('button', { name: 'Add another' }).click()
}
const toGo = win().getByRole('list', { name: 'To go on the bill' })
check(
  (await toGo.innerText()).includes('₦18,000') &&
    (await win().getByLabel(/Price/).inputValue()) === '',
  'each joins the list with its total, and the boxes are ready for the next',
)
await win().getByRole('button', { name: 'Take Pressing off this list' }).click()
check((await toGo.innerText()).includes('₦16,000'), 'one can be dropped before it goes on')
await putOn.click()
check(
  (await asking(page).innerText()).includes('Add 2 things, ₦16,000?'),
  'it asks once for the whole list',
)
await asking(page).getByRole('button', { name: 'Add them', exact: true }).click()
await win().getByText('2 things, ₦16,000 added to the bill.').waitFor()
check(
  db.chargeCalls === 2 && db.charges.filter((c) => c.what === 'Laundry').length === 2,
  'both go on in one go, the same thing twice included',
)
// Off again, so the sums below stay as they were.
db.charges.splice(1)
await win().getByRole('button', { name: 'Close' }).click()

// A refresh keeps it; the totals add up.
await page.reload()
await page.getByRole('heading', { level: 1, name: 'In house' }).waitFor()
await list().waitFor()
check(
  (await row('Ada Test').innerText()).includes('₦255,000 to pay'),
  'after a refresh, Ada still owes ₦255,000, with the soup',
)
const top = await page.locator('section[aria-label="Guests in house"] > div').first().innerText()
check(
  top.includes('₦125,000') && top.includes('₦375,000'),
  `the totals add up (${top.replace(/\n/g, ' ')})`,
)

// A guest with no price says where to set it.
await row('Bo Test').click()
check(
  (await win().innerText()).includes('No price a night yet') &&
    (await win().innerText()).includes('Not given'),
  'no price says where it is set; no phone says so',
)
await win().getByRole('button', { name: 'Close' }).click()

// Check out shows Chi's whole bill. While Chi owes, front desk may only take
// the payment; nothing is sent.
await row('Chi Test').click()
await win().getByRole('button', { name: 'Check out', exact: true }).click()
const leaving = asking(page)
const owing = await leaving.innerText()
check(
  owing.includes('Check out Chi Test?') &&
    owing.includes('₦120,000 is still to pay. Take the payment first.') &&
    owing.includes('Room, 1 night'),
  'check out shows the bill, line by line, and that the payment comes first',
)
check(
  (await leaving.getByRole('button', { name: 'Check out', exact: true }).count()) === 0 &&
    (await leaving.getByRole('button', { name: 'Let them leave owing' }).count()) === 0 &&
    !db.checkouts,
  'front desk is offered no way past an unpaid bill, and nothing is sent',
)
await shot('h3a-check-out-owes')
// Take the payment from there; it comes back to check out by itself.
await leaving.getByRole('button', { name: 'Take payment' }).click()
await win().getByRole('button', { name: 'Card' }).click()
await win().getByRole('button', { name: 'Record payment' }).click()
await asking(page).getByRole('button', { name: 'Take it', exact: true }).click()
await leaving.getByText('Paid in full. Thank you.').waitFor()
check(
  (await leaving.innerText()).includes('Check out Chi Test?'),
  'once paid, it is back at check out with the receipt',
)
await shot('h3-check-out-paid')
await leaving.getByRole('button', { name: 'Cancel' }).click()
check(!db.checkouts && !db.stays[2].checked_out_at, 'Cancel sends nothing')
check((await win().count()) === 1, 'Cancel leaves the guest window open')
await win().getByRole('button', { name: 'Check out', exact: true }).click()
await leaving.getByRole('button', { name: 'Check out', exact: true }).click()
await typePin(page, '1111')
await leaving.getByText('That PIN is not right').waitFor()
check(!db.checkouts, 'a wrong PIN checks nobody out')
await typePin(page)
await page.getByText('Chi Test is checked out. The room is free.').waitFor()
check(db.checkouts === 1 && !!db.stays[2].checked_out_at, 'Check out checks the guest out once')
check(!db.refusedOwes, 'the screen never sent a check out the database would refuse')
// The list reloads after the message shows; give it up to 5 seconds.
await row('Chi Test')
  .first()
  .waitFor({ state: 'detached', timeout: 5000 })
  .catch(() => {})
check(
  (await win().count()) === 0 && (await row('Chi Test').count()) === 0,
  'the window shuts and Chi leaves the list',
)
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 2b. As admin access ===================================================
db.role = 'admin'
await page.goto(`${site.base}/in-house/`)
await row('Ada Test').click()
// Take the soup off, with the PIN.
await win().getByRole('button', { name: 'Take Pepper soup off the bill' }).click()
check(
  (await asking(page).innerText()).includes('Take Pepper soup off the bill?'),
  'taking a charge off asks in the middle',
)
await typePin(page)
await win().getByText('Pepper soup taken off the bill.').waitFor()
check(!!db.charges[0].archived_at, 'admin access takes a charge off with the PIN')
await win().getByText('₦240,000', { exact: true }).waitFor()
check(true, 'still to pay drops by the charge')
// Let Ada leave owing: from the bill in check out, then danger and the PIN.
const openOwing = async () => {
  await win().getByRole('button', { name: 'Check out', exact: true }).click()
  await asking(page).getByRole('button', { name: 'Let them leave owing' }).click()
  await page.getByLabel('Your PIN').waitFor()
  return asking(page).innerText()
}
check(
  (await openOwing()).includes('Let Ada Test leave owing ₦240,000?'),
  'admin access is asked "Let Ada Test leave owing ₦240,000?"',
)
await shot('h3b-leave-owing')
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!db.leftOwing, 'Cancel lets nobody leave owing')
await openOwing()
await typePin(page, '1111')
await asking(page).getByText('That PIN is not right').waitFor()
check(!db.leftOwing, 'a wrong PIN lets nobody leave owing')
await typePin(page)
await page.getByText('Ada Test is checked out. The room is free.').waitFor()
check(db.leftOwing === 1 && !!db.stays[0].checked_out_at, 'Ada leaves owing, once')
db.stays[0].checked_out_at = null
db.role = 'front_desk'
db.stays[2].checked_out_at = null
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 3. Widths =============================================================
// A long charge on Ada's bill, so a name that could wrap is there to catch.
db.charges.push({
  id: 'c-long',
  stay_id: db.stays[0].id,
  what: 'Wash and iron, 5 pieces, same day',
  area: 'laundry',
  amount_minor: 1250000,
  added_at: new Date().toISOString(),
  archived_at: null,
})
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(`${site.base}/in-house/`)
  await list().waitFor()
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  await row('Ada Test').click()
  const box = await win().boundingBox()
  check(box && box.x >= 0 && box.x + box.width <= width, `the window fits at ${width}`)
  const lines = await win()
    .locator('a[href^="tel:"]')
    .evaluate((a) => a.getClientRects().length)
  check(lines === 1, `the phone number is on one line at ${width} (${lines})`)
  const split = [...(await wrappedMoney(list())), ...(await wrappedMoney(win()))]
  check(split.length === 0, `no amount breaks onto 2 lines at ${width} (${split.join(', ')})`)
  const long = await wrappedText(
    win(),
    'dt:not(:has(span)), dt > span, dd, ul[aria-label="Payments"] li > span',
  )
  check(long.length === 0, `no label, name or line takes 2 lines at ${width} (${long.join(' | ')})`)
  if (width === 1280) await shot('h3-desktop')
  if (width === 320) await shot('h3-phone-320')
  await page.keyboard.press('Escape')
}

await browser.close()
site.close()
finish('in-house')
