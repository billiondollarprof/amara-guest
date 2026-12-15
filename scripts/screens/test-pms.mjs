// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/test-pms.mjs: the test booking system's page (BUILD B.4), used as
 * a person testing the hook would, in a real browser.
 *
 * Checks: the form shows only what each event needs; Send posts the key and
 * only the fields for that event; each answer is listed newest first in
 * plain words, never with the guest's name or phone; a word from the
 * server is shown as text, never as code; the key is kept nowhere; no
 * sideways scroll at 320; no page errors. The Worker's own sending is
 * checked in worker/src/test-pms/index.test.ts.
 *
 * Usage: node scripts/screens/test-pms.mjs [folder for screenshots]
 */
import { createServer } from 'node:http'
import { check, chromium, finish, shotsFolder } from './lib.mjs'
import { PAGE, SCRIPT } from '../../worker/src/test-pms/page.ts'

const SHOTS = shotsFolder()
const KEY = 'agh_' + '0123456789abcdef'.repeat(4)
const sent = []
const answers = [
  { status: 200, result: 'ok' },
  { status: 409, result: 'room_booked' },
  { status: 200, result: '<img src=x onerror=alert(1)>' },
  { status: 200, result: 'already' },
]
const server = createServer((req, res) => {
  if (req.url === '/app.js') {
    res.writeHead(200, { 'content-type': 'text/javascript' })
    return res.end(SCRIPT)
  }
  if (req.url === '/send') {
    let text = ''
    req.on('data', (c) => (text += c))
    req.on('end', () => {
      sent.push(JSON.parse(text))
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify(answers[(sent.length - 1) % answers.length]))
    })
    return
  }
  res.writeHead(200, {
    'content-type': 'text/html',
    'content-security-policy':
      "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'",
  })
  res.end(PAGE)
}).listen(0)
const base = `http://127.0.0.1:${server.address().port}`

const browser = await chromium.launch()
const errors = []
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
const page = await context.newPage()
page.on('pageerror', (e) => errors.push(e.message))
page.on('dialog', (d) => {
  errors.push('a dialog opened: ' + d.message())
  void d.dismiss()
})
await page.goto(base)
await page.getByRole('heading', { name: 'Test booking system' }).waitFor()
check(
  (await page.getByLabel('Booking reference').inputValue()).startsWith('TEST-'),
  'a reference is filled in',
)
check(await page.getByLabel('Guest’s name').isVisible(), 'a booking asks for the guest')
check(await page.getByLabel('Arrives').isVisible(), 'a booking asks when they arrive')
await page.screenshot({ path: `${SHOTS}/pms-1-booking.png`, fullPage: true })

// 1. A booking: everything for it goes, with the key.
await page.getByLabel('Key from Details').fill(KEY)
const ref = await page.getByLabel('Booking reference').inputValue()
await page.getByRole('button', { name: 'Send' }).click()
await page.getByText('Done.').waitFor()
check(sent[0]?.key === KEY, 'Send carries the key')
check(
  sent[0]?.message.event === 'booking' &&
    sent[0]?.message.id === ref &&
    sent[0]?.message.room === '101' &&
    Boolean(sent[0]?.message.arrives) &&
    Boolean(sent[0]?.message.leaves),
  'a booking sends the reference, room and nights',
)
const list = page.locator('#answers')
check(!(await list.innerText()).includes('Test Guest'), 'the answers never show the guest’s name')
check(!(await list.innerText()).includes('0803'), 'the answers never show the phone')

// 2. A refusal reads in plain words, newest first.
await page.getByRole('button', { name: 'Send' }).click()
await page.getByText('That room is booked for those nights.').waitFor()
check(
  (await list.locator('li').first().innerText()).startsWith('room_booked'),
  'the newest answer is first',
)

// 3. A cancel sends only the reference.
await page.getByLabel('Event').selectOption('cancel')
check(!(await page.getByLabel('Guest’s name').isVisible()), 'a cancel hides the guest')
await page.getByRole('button', { name: 'Send' }).click()
await list.locator('li').nth(2).waitFor()
check(
  JSON.stringify(Object.keys(sent[2]?.message ?? {})) === '["event","id"]',
  'a cancel sends only the event and the reference',
)
check(
  (await list.locator('li').first().innerText()).includes('<img'),
  'a strange answer is shown as text, never run',
)

// 4. A check in: the guest only for a walk in, without the arrival date.
await page.getByLabel('Event').selectOption('check_in')
check(!(await page.getByLabel('Guest’s name').isVisible()), 'a check in hides the guest at first')
await page.getByLabel('A walk in, made today').check()
check(
  (await page.getByLabel('Guest’s name').isVisible()) &&
    !(await page.getByLabel('Arrives').isVisible()),
  'a walk in asks for the guest but not the arrival',
)
await page.getByRole('button', { name: 'New reference' }).click()
check(
  (await page.getByLabel('Booking reference').inputValue()) !== ref,
  'New reference makes a new one',
)
await page.getByRole('button', { name: 'Send' }).click()
await list.locator('li').nth(3).waitFor()
check(
  sent[3]?.message.event === 'check_in' &&
    sent[3]?.message.room === '101' &&
    !sent[3]?.message.arrives,
  'a walk in sends the guest and room, no arrival',
)
await page.screenshot({ path: `${SHOTS}/pms-2-answers.png`, fullPage: true })

// 5. The key is kept nowhere.
const kept = await page.evaluate(
  () =>
    JSON.stringify(localStorage) + JSON.stringify(sessionStorage) + document.cookie + location.href,
)
check(!kept.includes('agh_'), 'the key is kept nowhere')
await page.reload()
check((await page.getByLabel('Key from Details').inputValue()) === '', 'a refresh forgets the key')

// 6. A phone at 320.
await page.setViewportSize({ width: 320, height: 700 })
check(
  await page.evaluate(() => document.documentElement.scrollWidth <= 320),
  'no sideways scroll at 320',
)
await page.screenshot({ path: `${SHOTS}/pms-3-320.png`, fullPage: true })
await page.setViewportSize({ width: 1280, height: 800 })
await page.screenshot({ path: `${SHOTS}/pms-4-desktop.png` })

check(errors.length === 0, `no page errors (${errors.join('; ')})`)
await browser.close()
server.close()
finish('test booking system')
