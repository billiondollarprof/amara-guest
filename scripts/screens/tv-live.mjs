// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/tv-live.mjs: a room's TV on its live line (BUILD 3.3), in a real
 * browser with a stand-in line.
 *
 * Checks: a paired TV opens its line, with no key in the address; "look"
 * makes it ask again at once, so a welcome appears in under a second;
 * anything else on the line is ignored; while the line is up the TV asks
 * every 5 minutes, not every minute; when the line drops it asks every
 * minute again and reconnects by itself; the TV asks again when it wakes
 * or the network comes back; a TV still waiting for its code opens no line.
 * The Worker side is checked in worker/src/live.test.ts.
 *
 * Usage: build web/ (as for the other screen checks), then:
 *   node scripts/screens/tv-live.mjs [folder for screenshots]
 */
import { check, chromium, finish, json, serve, shotsFolder } from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const TOKEN = 'cd'.repeat(32)

const tv = { paired: true, welcome: null, asks: 0, lines: [] }
async function worker(route) {
  const path = new URL(route.request().url()).pathname
  if (path === '/api/tv/me') {
    tv.asks++
    if (!tv.paired)
      return json(route, {
        paired: false,
        code: 'ABCDEF',
        expiresAt: new Date(Date.now() + 9e5).toISOString(),
      })
    return json(route, {
      paired: true,
      venue: { name: 'The Palm Court' },
      room: { number: '101', name: null },
      welcome: tv.welcome,
    })
  }
  if (path === '/api/tv/welcome/seen') return json(route, { ok: true })
  return json(route, { error: 'not_found' }, 404)
}

const browser = await chromium.launch()
const errors = []
async function openTv() {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  await context.addInitScript((t) => localStorage.setItem('amara-guest-tv-token', t), TOKEN)
  await context.route(`${site.base}/api/**`, worker)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.routeWebSocket(/\/api\/tv\/live/, (ws) => {
    tv.lines.push(ws)
  })
  await page.clock.install()
  await page.goto(`${site.base}/tv/`)
  return { context, page }
}
const until = async (page, ok, what, ms = 5000) => {
  for (let t = 0; t < ms; t += 100) {
    if (ok()) return true
    await page.waitForTimeout(100)
  }
  console.log(`(waited for ${what})`)
  return false
}

// ===== 1. The line opens, and "look" brings the welcome at once ==============
let { context, page } = await openTv()
await page.getByRole('heading', { name: 'Room 101' }).waitFor()
check(await until(page, () => tv.lines.length === 1, 'the line'), 'a paired TV opens its live line')
check(!tv.lines[0].url().includes(TOKEN), 'the key is not in the line’s address')
const before = tv.asks
tv.welcome = { stayId: '00000000-0000-0000-0000-000000000001', name: 'Ada Test', visit: 1 }
tv.lines[0].send('<b>hello</b>')
await page.waitForTimeout(400)
check(tv.asks === before, 'anything but "look" on the line is ignored')
const sent = Date.now()
tv.lines[0].send('look')
await page.getByRole('heading', { name: 'Welcome, Ada Test' }).waitFor({ timeout: 2000 })
check(
  Date.now() - sent < 1000,
  `"look" brings the welcome in under a second (${Date.now() - sent} ms)`,
)
await page.screenshot({ path: `${SHOTS}/live-1-welcome.png` })

// ===== 2. Asking less while the line is up ==================================
tv.welcome = null
let asks = tv.asks
await page.clock.fastForward('03:00')
await page.waitForTimeout(300)
check(tv.asks - asks === 0, `with the line up, no ask for 3 minutes (${tv.asks - asks})`)
await page.clock.fastForward('02:30')
await page.waitForTimeout(300)
check(tv.asks - asks >= 1, 'it still asks every 5 minutes, so being unpaired is noticed')

// ===== 3. The line drops: asks every minute, and reconnects ==================
await tv.lines[0].close()
await page.waitForTimeout(300)
await page.clock.fastForward('00:05')
await page.waitForTimeout(300)
check(tv.lines.length === 2, `the TV reconnects by itself (${tv.lines.length} lines)`)
await tv.lines[1].close()
await page.waitForTimeout(500)
asks = tv.asks
await page.clock.fastForward('01:05')
await page.waitForTimeout(300)
check(tv.asks - asks >= 1, 'with the line down, it asks every minute again')

// ===== 4. Waking, and the network coming back ===============================
asks = tv.asks
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
await page.waitForTimeout(300)
check(tv.asks - asks >= 1, 'the TV asks again when it wakes')
asks = tv.asks
await page.evaluate(() => window.dispatchEvent(new Event('online')))
await page.waitForTimeout(300)
check(tv.asks - asks >= 1, 'the TV asks again when the network is back')
await context.close()

// ===== 5. A TV still waiting for its code opens no line ======================
tv.paired = false
tv.lines = []
;({ context, page } = await openTv())
await page.getByRole('heading', { name: 'Pair this TV' }).waitFor()
await page.waitForTimeout(500)
check(tv.lines.length === 0, 'a TV waiting for its code opens no line')
await context.close()

check(errors.length === 0, `no page errors (${errors.join('; ')})`)
await browser.close()
site.close()
finish('tv-live')
