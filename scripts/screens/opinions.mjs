// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/opinions.mjs: Private Opinions on a guest's phone (BUILD 4.1),
 * in a real browser, with a stand-in Worker.
 *
 * Checks: no code, a closed code and an unreachable Worker each say so
 * plainly; a hotel guest is asked about their stay, taps a face, gets the
 * reply that fits (a sad face also gets the front desk line), may change
 * the face, adds a note and sends once, even on a double tap; a failed
 * send keeps the note; a refresh says it was already shared; a restaurant
 * diner is asked about today; nothing spills sideways at 320 to 1280.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/opinions.mjs [folder for screenshots]
 */
import { check, chromium, finish, json, serve, shotsFolder, layoutWordFaults } from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const HOTEL = '0123456789abcdef0123456789abcdef'
const ASKS = 'How are you doing so far? We would love to hear from you.'
const CAFE = 'fedcba9876543210fedcba9876543210'
// The restaurant inside the hotel: its code does not know who is scanning.
const AREA = 'aaaabbbbccccddddeeeeffff00001111'

// ===== 1. A stand-in Worker ==================================================
// get: what GET answers (status). post: what POST answers next. sent: bodies.
const api = { get: 200, post: [], sent: [], already: false }
async function worker(route) {
  const req = route.request()
  const url = new URL(req.url())
  if (url.pathname !== '/api/opinions') return json(route, { error: 'not_found' }, 404)
  if (req.method() === 'GET') {
    const code = url.searchParams.get('c')
    if (api.get !== 200) return json(route, { error: 'x' }, api.get)
    if (code === HOTEL)
      return json(route, { venue: 'The Palm Court', kind: 'hotel', already: api.already })
    if (code === CAFE)
      return json(route, { venue: 'Café Lagos', kind: 'restaurant', already: false })
    if (code === AREA)
      return json(route, {
        venue: 'The Palm Court',
        kind: 'restaurant',
        already: false,
        asksRoom: true,
      })
    return json(route, { error: 'unknown' }, 404)
  }
  api.sent.push(req.postDataJSON())
  await new Promise((r) => setTimeout(r, 400))
  const status = api.post.shift() ?? 200
  if (status === 200) api.already = true
  return json(route, status === 200 ? { ok: true } : { error: 'x' }, status)
}

const browser = await chromium.launch()
const errors = []
async function open(path, width = 390, height = 844) {
  const context = await browser.newContext({ viewport: { width, height } })
  await context.route(`${site.base}/api/**`, worker)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${site.base}${path}`)
  return { context, page }
}
const heading = (page, name) => page.getByRole('heading', { name }).waitFor()

// ===== 2. Nowhere, and offline ===============================================
for (const path of ['/o/', '/o/?c=nonsense', `/o/?c=${'a'.repeat(32)}`]) {
  const { context, page } = await open(path)
  await heading(page, 'This link has closed.')
  check(true, `${path} says the link has closed`)
  await context.close()
}
api.get = 500
let { context, page } = await open(`/o/?c=${HOTEL}`)
await heading(page, 'We could not reach the page.')
api.get = 200
await page.getByRole('button', { name: 'Try again' }).click()
await page.getByText(ASKS).waitFor()
check(true, 'offline says so, and Try again opens the chat')
await context.close()

// ===== 3. A hotel guest: face, reply, change, note, send ======================
;({ context, page } = await open(`/o/?c=${HOTEL}`))
await page.getByText(ASKS).waitFor()
check(
  (await page.getByRole('group', { name: 'How do you feel?' }).getByRole('button').count()) === 5,
  'five faces',
)
await page.waitForTimeout(600)
await page.screenshot({ path: `${SHOTS}/p1-opinions-ask-390.png` })
// Count the soft sounds: each one is a tone made by the browser.
await page.evaluate(() => {
  window.poms = 0
  const make = AudioContext.prototype.createOscillator
  AudioContext.prototype.createOscillator = function () {
    window.poms += 1
    return make.call(this)
  }
})
await page.getByRole('button', { name: 'Disappointed' }).click()
// Each reply waits behind a typing sign first (Anthony, 2026-12-15).
check(
  (await page.getByLabel(/is typing$/).isVisible()) &&
    !(await page.getByText('We are sorry to hear that.').count()),
  'the reply waits behind a typing sign',
)
await page.waitForTimeout(300)
await page.screenshot({ path: `${SHOTS}/p1b-opinions-typing-390.png` })
await page.getByText('We are sorry to hear that.').waitFor()
check(!(await page.getByLabel(/is typing$/).count()), 'the typing sign goes when the reply lands')
check(
  (await page.evaluate(() => window.poms)) === 2,
  'a pom as the face is sent, and a pom as the reply lands',
)
check(
  await page.getByText('We are sorry to hear that.').isVisible(),
  'a sad face gets one short apology',
)
check(
  await page.getByText('For anything urgent, please call the front desk.').isVisible(),
  'and the front desk line, no promise that someone is coming',
)
check(
  !(await page.getByText(/coming|on (our|the) way|will call you/i).count()),
  'nothing promises a visit',
)
await page.getByRole('button', { name: 'Change' }).click()
await page.getByRole('button', { name: 'Very good' }).click()
await page.getByText('Wonderful, thank you.').waitFor()
check(await page.getByText('Wonderful, thank you.').isVisible(), 'a happy face gets a happy reply')
check(!(await page.getByText(/front desk/).count()), 'and no urgent line')
const box = page.getByLabel('Your note (you may leave it empty)')
await box.fill('x'.repeat(1200))
check((await box.inputValue()).length === 1000, 'a note stops at 1000 characters')
check(await page.getByText('0 characters left').isVisible(), 'and says how many are left')
await box.fill('Lovely pool 🌴, the shower ran cold on Tuesday')
await page.waitForTimeout(400)
await page.screenshot({ path: `${SHOTS}/p2-opinions-note-390.png` })

// The network fails once: the note stays, and Send works the second time.
api.post = [500]
await page.getByRole('button', { name: 'Send' }).click()
await page.getByRole('alert').filter({ hasText: 'could not send' }).waitFor()
check((await box.inputValue()).includes('shower ran cold'), 'a failed send keeps the note')
api.post = [429]
await page.getByRole('button', { name: 'Send' }).click()
await page.getByRole('alert').filter({ hasText: 'wait a minute' }).waitFor()
check(true, 'too many tries says wait a minute')
// A double tap sends once.
const before = api.sent.length
// Two taps in the same instant, before the screen can redraw.
await page.getByRole('button', { name: 'Send' }).evaluate((b) => {
  b.click()
  b.click()
})
await page.getByText('Thank you. Your opinion goes privately to The Palm Court.').waitFor()
check(api.sent.length === before + 1, `a double tap sends once (${api.sent.length - before})`)
const last = api.sent.at(-1)
check(
  last.code === HOTEL &&
    last.mood === 4 &&
    last.note.includes('🌴') &&
    Object.keys(last).length === 3,
  'it sends the code, the face and the note, nothing else',
)
check(!(await page.getByRole('button', { name: 'Change' }).count()), 'no Change once sent')
await page.waitForTimeout(500)
await page.screenshot({ path: `${SHOTS}/p3-opinions-thanks-390.png` })
await page.reload()
await heading(page, 'Thank you.')
check(
  await page.getByText('You have already shared your opinion on this stay.').isVisible(),
  'a refresh says it was already shared',
)
await context.close()

// Shared on another phone meanwhile: Send says already.
api.already = false
;({ context, page } = await open(`/o/?c=${HOTEL}`))
await page.getByRole('button', { name: 'Excellent' }).click()
api.post = [409]
await page.getByRole('button', { name: 'Send' }).click()
await heading(page, 'Thank you.')
check(true, 'shared from another phone first: Send says already')
await context.close()

// ===== 4. A restaurant diner ==================================================
api.already = false
;({ context, page } = await open(`/o/?c=${CAFE}`))
await page.getByText('How is everything at Café Lagos today?').waitFor()
await page.getByRole('button', { name: 'Not good' }).click()
await page.getByText('For anything urgent, please speak to a member of staff.').waitFor()
check(
  await page.getByText('For anything urgent, please speak to a member of staff.').isVisible(),
  'a diner is pointed to the staff, not a front desk',
)
await context.close()

// ===== 4b. In the hotel's restaurant: the room number, only if they wish ======
const ROOM = 'Your room number, if you are staying with us'
for (const [typed, sent] of [
  ['', undefined],
  [' 204 ', '204'],
]) {
  ;({ context, page } = await open(`/o/?c=${AREA}`, 320, 800))
  await page.getByRole('button', { name: 'Excellent' }).click()
  await page.getByLabel(ROOM).fill(typed)
  if (typed) await page.screenshot({ path: `${SHOTS}/p6-opinions-room-320.png`, fullPage: true })
  const faults = await layoutWordFaults(page)
  check(faults.length === 0, `nothing wraps or spills with the room (${faults.join(' | ')})`)
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByText('Thank you', { exact: false }).first().waitFor()
  check(api.sent.at(-1).room === sent, `the room goes as ${sent}, typed as "${typed}"`)
  await context.close()
}
for (const code of [HOTEL, CAFE]) {
  api.already = false
  ;({ context, page } = await open(`/o/?c=${code}`))
  await page.getByRole('button', { name: 'Excellent' }).click()
  await page.getByRole('button', { name: 'Send' }).waitFor()
  check(!(await page.getByLabel(ROOM).count()), 'a room, or a restaurant alone, is not asked')
  await context.close()
}

// ===== 5. Nothing spills sideways ============================================
api.already = false
for (const width of [320, 390, 768, 1280]) {
  ;({ context, page } = await open(`/o/?c=${HOTEL}`, width, 800))
  await page.getByRole('button', { name: 'Excellent' }).click()
  await page.getByLabel('Your note (you may leave it empty)').fill('W'.repeat(300))
  const spill = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  check(spill <= 0, `nothing spills sideways at ${width} (${spill})`)
  {
    const faults = await layoutWordFaults(page)
    check(faults.length === 0, `nothing wraps or spills at ${width} (${faults.join(' | ')})`)
  }
  if (width === 320) await page.screenshot({ path: `${SHOTS}/p4-opinions-320.png` })
  if (width === 1280) await page.screenshot({ path: `${SHOTS}/p5-opinions-1280.png` })
  await context.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('Private Opinions')
