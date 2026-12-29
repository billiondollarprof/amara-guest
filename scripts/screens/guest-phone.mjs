// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/guest-phone.mjs: the Concierge on a guest's own phone, opened by
 * the QR code on the room's TV, in a real browser with a stand-in Worker.
 *
 * Checks: the question and its faces come first, ordering under them; the
 * menus are the TV's, searched, counted and totalled; a double tap sends one
 * order; a dropped network keeps what was chosen; the phone's Back button
 * and a refresh both come back to the question; what was typed there is
 * kept; a thing is asked for on the second tap, never the first; a time
 * picked is the time sent; a guest who already shared can still order; after
 * check out, and for a restaurant, only Private Opinions; what the hotel
 * switched off is gone; no price, name or room is ever sent; nothing
 * spills from 320 to 1280, and every button is big enough for a thumb.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/guest-phone.mjs [folder for screenshots]
 */
import { check, chromium, finish, json, serve, shotsFolder, layoutWordFaults } from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const CODE = '0123456789abcdef0123456789abcdef'
const id = (n) => `00000000-0000-4000-8000-00000000000${n}`
const dish = (n, section, name, naira, department) => ({
  id: id(n),
  section,
  name,
  priceMinor: naira * 100,
  department,
})
const MENU = [
  dish(1, 'Breakfast', 'Akara and pap', 2500, 'kitchen'),
  dish(2, 'Mains', 'Jollof rice and grilled chicken', 8500, 'kitchen'),
  dish(3, 'Mains', 'Pounded yam and egusi with assorted meat and stockfish', 125000, 'kitchen'),
  dish(4, 'Cocktails', 'Chapman', 3500, 'bar'),
]

// ===== 1. A stand-in Worker ==================================================
const fresh = () => ({
  kind: 'hotel',
  staying: true,
  already: false,
  off: [],
  menu: MENU,
  asks: [],
  answer: 'ok',
  fail: false,
  sent: [],
})
let api = fresh()
async function worker(route) {
  const req = route.request()
  const path = new URL(req.url()).pathname
  if (path === '/api/opinions')
    return json(route, { venue: 'The Palm Court', kind: api.kind, already: api.already })
  if (path === '/api/guest') {
    if (api.fail) return route.abort()
    if (!api.staying || api.kind !== 'hotel') return json(route, { error: 'unknown' }, 404)
    return json(route, {
      kind: 'hotel',
      off: api.off,
      guest: true,
      asks: api.asks,
      menu: api.menu,
      departments: [
        { job: 'kitchen', name: 'Kitchen', dial: null },
        { job: 'bar', name: 'Pool Bar', dial: null },
      ],
      venue: 'The Palm Court',
      room: '101',
      currency: 'NGN',
    })
  }
  if (path === '/api/guest/ask' || path === '/api/guest/order') {
    if (api.fail) return route.abort()
    const body = req.postDataJSON()
    api.sent.push(body)
    await new Promise((r) => setTimeout(r, 250))
    if (api.answer === 'ok')
      api.asks = [
        {
          kind: body.kind ?? 'room_service',
          choice: body.choice ?? null,
          askedAt: new Date().toISOString(),
          doneAt: null,
        },
        ...api.asks,
      ]
    return json(route, { result: api.answer }, api.answer === 'ok' ? 200 : 409)
  }
  return json(route, { error: 'not_found' }, 404)
}

const browser = await chromium.launch()
const errors = []
async function open(width = 390, height = 844) {
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: true })
  await context.route(`${site.base}/api/**`, worker)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(8000)
  await page.goto(`${site.base}/o/?c=${CODE}`)
  return { context, page }
}
const faces = (page) => page.getByRole('group', { name: 'How do you feel?' })
const orders = (page) => page.getByRole('region', { name: 'Order from your phone' })
const card = (page, name) => page.getByRole('button', { name })
const said = (page) => page.getByRole('status').filter({ visible: true }).innerText()

// ===== 2. The question first, then ordering ==================================
let { context, page } = await open()
await orders(page).waitFor()
check(await faces(page).isVisible(), 'the faces are there by the time ordering shows')
const [f, o] = [await faces(page).boundingBox(), await orders(page).boundingBox()]
check(f.y + f.height <= o.y, 'the question is above, ordering under it')
check(
  await page.getByText('How are you doing so far? We would love to hear from you.').isVisible(),
  'it leads with the question',
)
check(await page.getByText('Opinions and Concierge').isVisible(), 'the page says what it is')
check(
  (await orders(page).getByRole('button').count()) === 3 &&
    /From the Pool Bar/.test(await orders(page).innerText()),
  "food, drinks and anything else, by the departments' own names",
)
await page.waitForTimeout(400)
await page.screenshot({ path: `${SHOTS}/g1-phone-first-390.png` })
await page.getByRole('button', { name: 'Very good' }).click()
await page.getByLabel('Your note (you may leave it empty)').fill('Lovely pool')

// ===== 3. Ordering food ======================================================
await card(page, /Order food/).click()
await page.getByRole('heading', { name: 'Kitchen', level: 1 }).waitFor()
check(!(await page.getByText('Chapman').count()), "the bar's drinks are not on the kitchen's menu")
const send = page.getByRole('button', { name: /Send order/ })
check(await send.isDisabled(), 'nothing chosen, nothing to send')
await page.getByLabel('Search the menu').fill('chicken')
await page.getByLabel(/One more Jollof/).waitFor()
check(!(await page.getByText('Akara and pap').count()), 'the search narrows the menu')
await page.getByLabel(/One more Jollof/).click()
await page.getByLabel(/One more Jollof/).click()
await page.getByLabel('Search the menu').fill('')
await page.getByLabel(/One more Akara/).click()
await page.getByLabel(/One more Akara/).click()
await page.getByLabel(/One less Akara/).click()
check(/₦19,500/.test(await send.innerText()), `the total adds up (${await send.innerText()})`)
await page.screenshot({ path: `${SHOTS}/g2-phone-menu-390.png` })
api.fail = true
await send.click()
await page.getByText('That did not send.').waitFor()
check(/₦19,500/.test(await send.innerText()), 'a dropped network keeps what was chosen')
api.fail = false
await send.evaluate((b) => {
  b.click()
  b.click()
})
await page.getByText('Thank you. The Kitchen has your order.').waitFor()
check(
  JSON.stringify(api.sent) ===
    JSON.stringify([
      {
        code: CODE,
        items: [
          { dish: id(1), qty: 1 },
          { dish: id(2), qty: 2 },
        ],
      },
    ]),
  `a double tap sends one order: the code, the dishes and how many (${JSON.stringify(api.sent)})`,
)
const receipt = await page.locator('main:visible').innerText()
check(
  /Order sent/.test(receipt) &&
    /2 × Jollof/.test(receipt) &&
    /1 × Akara/.test(receipt) &&
    /₦19,500/.test(receipt) &&
    !(await send.count()),
  'the order is shown back with its total, and there is nothing left to send again',
)
await page.screenshot({ path: `${SHOTS}/g3-phone-sent-390.png` })
await card(page, 'Done').click()
await orders(page).waitFor()
check(
  (await page.getByLabel('Your note (you may leave it empty)').inputValue()) === 'Lovely pool',
  'Done returns to the question, with what was typed',
)
await card(page, /Order food/)
  .getByText(/^Ordered at/)
  .waitFor()
check(true, 'and Order food says when it was ordered')
await card(page, /Order food/).click()
await page.getByText(/Your last order is with them/).waitFor()
check(true, 'opened again, the menu says the last order is with them')
await page.reload()
await orders(page).waitFor()
check(await faces(page).isVisible(), 'a refresh inside a menu comes back to the question')

// ===== 4. Asking for something ===============================================
api.sent = []
await card(page, /Ask for something/).click()
await card(page, /^Fresh towels/).click()
await page.waitForTimeout(400)
check(api.sent.length === 0, 'one tap on a card asks for nothing')
await card(page, 'Send request').click()
await page.getByText('Thank you. The team has your request: fresh towels.').waitFor()
await card(page, /^Wake up call/).click()
check(
  (await page.getByLabel('What time should we wake you?').getByRole('combobox').inputValue()) ===
    '07:00',
  'the wake up call opens on 7 am',
)
await page.getByRole('combobox').selectOption('05:30')
await page.screenshot({ path: `${SHOTS}/g4-phone-ask-390.png` })
await card(page, 'Send request').click()
await page.getByText('Thank you. The team has your request: wake up call, 5:30 am.').waitFor()
await card(page, /^A taxi/).click()
await card(page, 'In 30 minutes').click()
await page.getByText(/The team has your request: a taxi/).waitFor()
check(
  JSON.stringify(api.sent.map((s) => [s.kind, s.choice])) ===
    '[["towels",null],["wake_up","05:30"],["taxi","30"]]' && api.sent.every((s) => s.code === CODE),
  `each thing is asked once, with the time picked (${JSON.stringify(api.sent)})`,
)
for (const [answer, words] of [
  ['asked', 'The team already has this request.'],
  ['busy', 'For anything more, please call the front desk'],
  ['no_guest', 'Your stay has ended, so ordering is closed.'],
]) {
  api.answer = answer
  await card(page, /^Extra pillows/).click()
  await card(page, 'Send request').click()
  await page.getByText(words).waitFor()
  check((await said(page)).includes(words), `"${answer}" reads: ${words}`)
  await card(page, /^Extra pillows/).click()
}
await context.close()

// ===== 5. Who sees what ======================================================
api = { ...fresh(), already: true }
;({ context, page } = await open())
await orders(page).waitFor()
check(
  /already shared/.test(await page.locator('main').innerText()) &&
    /Need anything else/.test(await orders(page).innerText()),
  'a guest who has shared can still order',
)
await context.close()
api = { ...fresh(), off: ['bar_service'], menu: MENU.filter((d) => d.department === 'bar') }
;({ context, page } = await open())
await orders(page).waitFor()
check(
  !/Order drinks|Order food/.test(await orders(page).innerText()),
  'a department switched off, or with no menu, has no order button',
)
await card(page, /Ask for something/).click()
await page.getByRole('heading', { name: 'Ask for something' }).waitFor()
check(
  (await page.getByText('Room service').count()) === 1,
  'with no menu yet, food can still be asked for',
)
await context.close()
for (const [who, change] of [
  ['a guest who has checked out', { staying: false }],
  ['a restaurant', { kind: 'restaurant' }],
]) {
  api = { ...fresh(), ...change }
  ;({ context, page } = await open())
  await faces(page).waitFor()
  await page.waitForTimeout(500)
  const words = await page.locator('main').innerText()
  check(
    !(await orders(page).count()) && /private opinions/i.test(words) && !/concierge/i.test(words),
    `${who} sees Private Opinions alone`,
  )
  await context.close()
}
// Checked out while the menu is open: the next look closes it.
api = fresh()
;({ context, page } = await open())
await card(page, /Order food/).click()
api.staying = false
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
await faces(page).waitFor({ timeout: 40_000 })
check(!(await orders(page).count()), 'checked out meanwhile, the menu closes')
await context.close()

// ===== 6. Every width ========================================================
for (const width of [320, 360, 390, 768, 1280]) {
  api = fresh()
  ;({ context, page } = await open(width, 740))
  await orders(page).waitFor()
  for (const [where, name] of [
    ['the question', null],
    ['the menu', /Order food/],
    ['the list', /Ask for something/],
  ]) {
    if (name) await card(page, name).click()
    if (where === 'the menu')
      for (let i = 0; i < 12; i++) await page.getByLabel(/One more Pounded/).click()
    if (where === 'the list') await card(page, /^Wake up call/).click()
    await page.waitForTimeout(250)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    check(wide <= 0, `${where} does not spill sideways at ${width}`)
    // A long dish name may take two lines: cutting it would hide the dish.
    const faults = (await layoutWordFaults(page)).filter(
      (t) => !(t.endsWith('takes 2 lines') && MENU.some((d) => d.name.startsWith(t.slice(1, 20)))),
    )
    check(faults.length === 0, `no words spill, ${where} at ${width} (${faults.join(' | ')})`)
    if (!name) {
      // Five faces in a row, inside the page, each word inside its key
      // (they once ran 6 pixels past the edge at 320, unseen).
      const [row, keys] = [await orders(page).boundingBox(), faces(page).getByRole('button')]
      const out = await keys.evaluateAll(
        (els, edge) =>
          els
            .filter((e) => {
              const [b, w] = [e, e.querySelector('small')].map((x) => x.getBoundingClientRect())
              const range = document.createRange()
              range.selectNodeContents(e.querySelector('small'))
              const t = range.getBoundingClientRect()
              return b.right > edge + 0.5 || w.right > b.right || t.width > b.width - 4
            })
            .map((e) => e.textContent),
        row.x + row.width,
      )
      check(out.length === 0, `the five faces fit at ${width} (${out.join(' | ')})`)
    }
    const small = await page
      .locator('button:visible, select:visible, input:visible')
      .evaluateAll((els) =>
        els
          .filter((e) => e.getBoundingClientRect().height < 43.5)
          .map((e) => e.textContent || e.getAttribute('aria-label')),
      )
    const mine = small.filter((t) => t !== 'Change')
    check(mine.length === 0, `every button takes a thumb, ${where} at ${width} (${mine.join('|')})`)
    if (width === 320)
      await page.screenshot({ path: `${SHOTS}/g5-${where.replace(/\W/g, '-')}-320.png` })
    if (name) await page.goBack()
  }
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('Guest phone')
