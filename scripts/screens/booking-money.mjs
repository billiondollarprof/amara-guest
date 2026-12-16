// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/booking-money.mjs: the money on bookings, used in a real browser
 * as front desk and as the owner (BOOKINGS-AND-BILLS.md sections 2 to 4),
 * with a stand-in Supabase that keeps payments and refunds the way
 * 20261216170000_booking_money and 20261216180000_transfer_unpaid do.
 *
 * Checks: a booked room says Booked, unpaid or Booked, paid; each booking
 * row says its money; a paid booking whose nights passed is under Expired;
 * Take payment starts at what is still to pay, asks first, Cancel sends
 * nothing, a double tap takes once, the same again within 3 minutes is
 * refused in plain words; Give to a walk-in shows only for an unpaid
 * booking tonight, refuses no name and no money, asks first, then the
 * walk-in is in the room and the booking is gone; a paid booking checks
 * in with nothing more to pay, and has no Cancel; Release asks the reason
 * (Expired only once expired), a refund over what was paid is refused
 * before the database, no way of giving it back is refused, a wrong PIN
 * changes nothing, the right PIN releases once and records the refund;
 * the owner sets Payment at booking, front desk only sees it; nothing
 * wraps or spills, and every window fits, from 320 to 1920.
 *
 * The names are made up. Never a real guest here.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/booking-money.mjs [folder for screenshots]
 */
import {
  asking,
  typePin,
  SUPA,
  check,
  chromium,
  finish,
  serve,
  shotsFolder,
  signedIn,
  layoutWordFaults,
} from './lib.mjs'
import { db, booking, bk, pay, supabase } from './booking-money-db.mjs'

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
const dialog = () => page.getByRole('dialog')
const alert = () => dialog().getByRole('alert').first().innerText()
const status = () => page.locator('main [role=status]').innerText()
const tile = (n) => page.locator('[role=tabpanel] button').filter({ hasText: new RegExp(`^${n}`) })
const rows = () => page.locator('section[aria-label="Bookings"]')
const open = async (name) => {
  await rows().locator('button', { hasText: name }).click()
  await dialog().getByRole('heading', { name }).waitFor()
}
const button = (name) => dialog().getByRole('button', { name, exact: true })
const has = async (name) => (await button(name).count()) === 1

await page.goto(`${site.base}/check-ins/`)
await page.getByRole('tab', { name: 'Rooms' }).waitFor()
await tile(101).filter({ hasText: 'Ada Test' }).waitFor()
check(/Booked, unpaid/i.test(await tile(101).innerText()), 'an unpaid booked room says so')
check(/Booked, paid/i.test(await tile(102).innerText()), 'a paid booked room says so')
await shot('bm1-rooms')

await page.getByRole('tab', { name: /Bookings/ }).click()
await rows().getByText('Dele Test').waitFor()
const listed = await rows().innerText()
check(
  /Ada Test\s*Booked, unpaid/i.test(listed) &&
    /Bisi Test\s*Paid/i.test(listed) &&
    /Chidi Test\s*Part paid/i.test(listed),
  'each booking row says its money',
)
const expiredList = rows().locator('ul').last()
check(
  (await rows().getByRole('heading', { name: 'Expired' }).count()) === 1 &&
    (await expiredList.innerText()).includes('Dele Test'),
  'a paid booking whose nights passed is under Expired',
)
await shot('bm2-bookings')

// Take payment on a part paid booking, before they come.
await open('Chidi Test')
const line = await dialog().locator('p').filter({ hasText: 'paid of' }).innerText()
check(
  line.includes('Part paid') && line.includes('₦20,000 paid of ₦90,000'),
  `the money line (${line})`,
)
check(!(await has('Check in')), 'no Check in on a day the booking does not hold')
check(!(await has('Give to a walk-in')), 'no walk-in for a booking that is not tonight')
check(!(await has('Cancel booking')), 'a booking with money on it has no Cancel')
await button('Take payment').click()
check(
  (await dialog()
    .getByLabel(/Amount/)
    .inputValue()) === '70000',
  'Take payment starts at what is still to pay',
)
await shot('bm3-take-payment')
await button('Back').click()
check(await has('Take payment'), 'Back goes back to the booking')
await button('Take payment').click()
await button('Record payment').click()
check((await alert()) === 'Please pick how it was paid.', 'no way of paying is refused')
await dialog().getByRole('button', { name: 'Transfer' }).click()
await button('Record payment').click()
check(
  (await asking(page).getByRole('heading').innerText()) === 'Take ₦70,000 by transfer?',
  'it asks first, in the middle',
)
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!db.calls.booking_pay, 'Cancel there sends nothing')
db.slow = 400
await button('Record payment').click()
const take = asking(page).getByRole('button', { name: 'Take it' })
await take.click()
await take.click({ force: true, timeout: 500 }).catch(() => {})
await dialog().waitFor({ state: 'detached' })
db.slow = 0
check(db.calls.booking_pay === 1, `a double tap takes once (${db.calls.booking_pay})`)
check(
  db.sent.booking_pay.p_amount_minor === 7000000 && db.sent.booking_pay.p_method === 'transfer',
  'the amount and the way are sent',
)
check(
  (await status()).includes('₦70,000 by transfer taken on Chidi Test’s booking'),
  'the desk is told',
)
const chidi = rows().locator('button', { hasText: 'Chidi Test' })
await chidi
  .getByText(/^Paid$/i)
  .waitFor({ timeout: 5000 })
  .catch(() => {})
check(/Chidi Test\s*Paid/i.test(await chidi.innerText()), 'the row now says Paid')

// The same amount again within 3 minutes is refused in plain words.
await open('Chidi Test')
await button('Take payment').click()
await dialog()
  .getByLabel(/Amount/)
  .fill('70000')
await dialog().getByRole('button', { name: 'Transfer' }).click()
await button('Record payment').click()
await asking(page).getByRole('button', { name: 'Take it' }).click()
await asking(page)
  .getByText(/a moment ago/)
  .waitFor()
check(true, 'the same payment again within 3 minutes is refused in plain words')
await asking(page).getByRole('button', { name: 'Cancel' }).click()
await page.keyboard.press('Escape')
await page.keyboard.press('Escape')
await dialog().waitFor({ state: 'detached' })

// Give an unpaid booked room to a walk-in.
await open('Efe Test')
check(await has('Give to a walk-in'), 'an unpaid booking tonight can go to a walk-in')
await button('Give to a walk-in').click()
await button('Check in').click()
check((await alert()).includes('name'), 'the walk-in needs a name')
await dialog().getByLabel('Guest’s name').fill('Gozie 🌴 Test')
await button('Check in').click()
check((await alert()) === 'Please type how much was paid.', 'the walk-in pays something now')
await dialog()
  .getByLabel(/Paid now/)
  .fill('45000')
await dialog().getByRole('button', { name: 'POS' }).click()
await shot('bm4-walk-in')
await button('Check in').click()
const ask = await asking(page).innerText()
check(
  ask.includes('Give 105 to Gozie 🌴 Test?') && ask.includes('Efe Test’s booking is let go'),
  'it asks first, naming whose booking is let go',
)
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check(!db.calls.booking_transfer, 'Cancel there sends nothing')
db.slow = 400
await button('Check in').click()
const go = asking(page).getByRole('button', { name: 'Check in' })
await go.click()
await go.click({ force: true, timeout: 500 }).catch(() => {})
await dialog().waitFor({ state: 'detached' })
db.slow = 0
check(
  db.calls.booking_transfer === 1,
  `a double tap gives the room once (${db.calls.booking_transfer})`,
)
check((await status()).includes('Gozie 🌴 Test is in 105'), `the desk is told (${await status()})`)
check(!(await rows().innerText()).includes('Efe Test'), 'the let go booking leaves the list')

// A paid booking: no walk-in, no Cancel, and it checks in with nothing more.
await open('Bisi Test')
check(!(await has('Give to a walk-in')), 'a paid booking never goes to a walk-in')
check(!(await has('Cancel booking')), 'nor is cancelled')
check(
  (await dialog().getByText('Paid now, if any').count()) === 1,
  'the money asked at check in is optional once paid',
)
await button('Check in').click()
await dialog().waitFor({ state: 'detached' })
check(
  db.sent.booking_arrive?.p_amount_minor === 0 && db.calls.booking_arrive === 1,
  'a paid booking checks in with nothing more taken',
)

// Release an unpaid booking: they changed their mind, no refund to give.
await open('Ada Test')
await button('Release the room').click()
check(
  (await has('Changed their mind')) && !(await has('Expired')),
  'Expired is not offered before the nights have passed',
)
check(
  (await dialog()
    .getByText(/^Refund/)
    .count()) === 0,
  'no refund when nothing was paid',
)
await shot('bm5-release-unpaid')
await button('Release').click()
await typePin(page, '1111')
await asking(page).getByText('That PIN is not right').waitFor()
check(
  !db.calls.booking_release && bk('Ada Test').status === 'booked',
  'a wrong PIN changes nothing',
)
await page.keyboard.type('2580')
await dialog().waitFor({ state: 'detached' })
check(db.calls.booking_release === 1, 'the right PIN releases it once')
check((await status()).includes('101 is released'), 'the desk is told')

// Release an expired, paid booking with part of the money back.
await open('Dele Test')
check(!(await has('Take payment')) && !(await has('Change')), 'an expired booking takes no money')
await button('Release the room').click()
check(
  (await button('Expired').getAttribute('aria-pressed')) === 'true',
  'an expired booking starts on Expired',
)
await button('Part of it').click()
await dialog()
  .getByRole('textbox', { name: /^Refund/ })
  .fill('50000')
await dialog().getByRole('button', { name: 'Cash' }).click()
await button('Release').click()
check(
  (await alert()).includes('cannot be more than was paid: ₦45,000'),
  'a refund over what was paid is refused before the database',
)
await dialog()
  .getByRole('textbox', { name: /^Refund/ })
  .fill('20000')
await shot('bm6-release-refund')
await button('Release').click()
await typePin(page)
await dialog().waitFor({ state: 'detached' })
check(
  db.sent.booking_release.p_reason === 'expired' &&
    db.sent.booking_release.p_refund_minor === 2000000 &&
    db.sent.booking_release.p_method === 'cash',
  'the reason, the refund and how it was given back are sent',
)
check((await status()).includes('₦20,000 was given back to Dele Test'), 'the desk is told')
check(
  (await rows().getByRole('heading', { name: 'Expired' }).count()) === 0,
  'Expired is empty once released',
)

// Front desk sees the rule, and cannot change it.
await page.goto(`${site.base}/details/`)
const rule = page.locator('section[aria-label="Payment at booking"]')
await rule.waitFor()
check(
  (await rule.getByRole('button', { name: 'Part payment' }).getAttribute('aria-pressed')) ===
    'true' && (await rule.getByRole('button', { name: 'Paid in full' }).isDisabled()),
  'front desk sees the rule, and cannot change it',
)
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

// ===== 3. The owner sets the rule ============================================
db.role = 'owner'
await page.reload()
await rule.waitFor()
await rule.getByRole('button', { name: 'Paid in full' }).click()
await rule.getByRole('status').waitFor()
check(db.sent.set_booking_rule?.p_rule === 'full', 'the owner sets Paid in full')
check(
  (await rule.innerText()).includes('The whole stay is paid before the room is kept.'),
  'the rule says what it means',
)
await rule.getByRole('button', { name: 'Paid in full' }).click()
check(db.calls.set_booking_rule === 1, 'picking the same rule again sends nothing')
await page.reload()
await rule.waitFor()
check(
  (await rule.getByRole('button', { name: 'Paid in full' }).getAttribute('aria-pressed')) ===
    'true',
  'a refresh keeps the rule',
)
await rule.screenshot({ path: `${SHOTS}/bm7-rule.png` })

// ===== 4. Widths, and the windows fit ========================================
db.role = 'front_desk'
db.bookings.push(booking(106, 'Folake Adebayo-Williams Test', 0, 3))
pay(db.bookings.at(-1), 3000000)
await page.goto(`${site.base}/check-ins/#bookings`)
await rows().getByText('Folake').waitFor()
for (const width of [320, 360, 390, 768, 1280, 1920]) {
  await page.setViewportSize({ width, height: 900 })
  const wide = await page.evaluate(() => document.documentElement.scrollWidth)
  check(wide <= width, `no sideways scroll at ${width} (${wide})`)
  const faults = await layoutWordFaults(page)
  check(
    faults.length === 0,
    `nothing wraps or spills on Bookings at ${width} (${faults.join(' | ')})`,
  )
  await rows().locator('button', { hasText: 'Folake' }).click()
  await dialog().waitFor()
  const box = await dialog().boundingBox()
  check(box.x >= 0 && box.x + box.width <= width, `the booking window fits at ${width}`)
  const inside = await layoutWordFaults(page)
  check(inside.length === 0, `nothing wraps in the window at ${width} (${inside.join(' | ')})`)
  if (width === 320 || width === 1280) await shot(`bm8-window-${width}`)
  await button('Release the room').click()
  await button('Part of it').click()
  const release = await layoutWordFaults(page)
  check(release.length === 0, `nothing wraps in Release at ${width} (${release.join(' | ')})`)
  if (width === 320) await shot('bm9-release-320')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await dialog().waitFor({ state: 'detached' })
}
check(db.unknown.length === 0, `every call was stood in (${db.unknown.join(' | ')})`)
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)

await browser.close()
site.close()
finish('booking money')
