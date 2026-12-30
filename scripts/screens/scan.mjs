// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/scan.mjs: Scan the TV, with a made up camera. The browser plays a
 * film to the page as if it were the phone's camera: first a square code that
 * is not ours, then a TV's.
 *
 * The site is served with its real security headers, so this also proves the
 * browser lets our own pages use the camera, and nothing else.
 */
import { writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { encode } from 'uqr'
import {
  SUPA,
  USER,
  asking,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve({ headers: true })

// ===== 1. The film: a TV across a room, a little grey, the code off centre ====
const [W, H] = [640, 480]
function picture(text) {
  const { size, data } = encode(text, { ecc: 'M', border: 0 })
  const dot = 5
  const [left, top] = [300, 90]
  const frame = Buffer.alloc((W * H * 3) / 2, 128)
  frame.fill(70, 0, W * H)
  for (let y = top - 20; y < top + size * dot + 20; y++)
    for (let x = left - 20; x < left + size * dot + 20; x++) {
      const [row, col] = [Math.floor((y - top) / dot), Math.floor((x - left) / dot)]
      frame[y * W + x] = data[row]?.[col] ? 40 : 205
    }
  return frame
}
const film = join(tmpdir(), `amara-scan-${process.pid}.y4m`)
const other = picture('https://example.com/menu')
const ours = picture(`${site.base}/tvs/?code=KMRTXH`)
const wall = Buffer.alloc(other.length, 128)
const frames = []
// Not ours, then a bare wall for 4 seconds, then the TV.
for (let i = 0; i < 90; i++)
  frames.push(Buffer.from('FRAME\n'), i < 25 ? other : i < 65 ? wall : ours)
writeFileSync(
  film,
  Buffer.concat([Buffer.from(`YUV4MPEG2 W${W} H${H} F10:1 Ip A1:1 C420jpeg\n`), ...frames]),
)

const room = {
  id: '00000000-0000-0000-0000-0000000000c1',
  venue_id: '00000000-0000-0000-0000-0000000000b1',
  number: '101',
  floor: '1',
  name: null,
  archived_at: null,
}
const VENUE = {
  id: room.venue_id,
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
let paired = 0
async function supabase(route) {
  const path = new URL(route.request().url()).pathname
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: 'front_desk', venue: VENUE }])
  if (path === '/rest/v1/rooms') return json(route, [room])
  if (path === '/rest/v1/rpc/tv_pair_room') paired++
  if (path === '/rest/v1/rpc/tv_pair_room') return json(route, 'ok')
  return json(route, [])
}

const browser = await chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    `--use-file-for-fake-video-capture=${film}`,
  ],
})
const errors = []
async function open(allowed) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  // Remembers the camera, to see that it is switched off afterwards.
  // The made up camera always says yes, so a no is stood in for.
  await page.addInitScript((yes) => {
    const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (want) => {
      if (!yes) throw new DOMException('Permission denied', 'NotAllowedError')
      return (window.cam = await real(want))
    }
  }, allowed)
  await page.goto(`${site.base}/tvs/`)
  await page.getByRole('button', { name: 'Scan the TV' }).click()
  return page
}
const live = (page) =>
  page.evaluate(() => window.cam.getTracks().some((t) => t.readyState === 'live'))

// ===== 2. The camera allowed =================================================
const page = await open(true)
const window2 = asking(page)
await window2.getByText('That code is not for pairing a TV').waitFor({ timeout: 15_000 })
check(await window2.isVisible(), 'a square code that is not ours is said, and it keeps looking')
await page.screenshot({ path: `${SHOTS}/scan-looking-390.png` })
await window2.getByText('That code is not for pairing a TV').waitFor({ state: 'detached' })
check(await window2.isVisible(), 'the warning goes once that code is out of view')
await window2.waitFor({ state: 'detached', timeout: 15_000 })
check(
  await page.getByLabel('Code K M R T X H').isVisible(),
  'the TV’s code is read by itself, and its letters are in',
)
check(!(await live(page)), 'the camera goes off once it is read')
check(paired === 0, 'scanning pairs nothing by itself')
await page.screenshot({ path: `${SHOTS}/scan-found-390.png` })

// Cancel switches the camera off.
await page.getByRole('button', { name: 'Not the same? Type them' }).click()
await page.getByRole('button', { name: 'Scan the TV' }).click()
await page.waitForFunction(() => window.cam.getTracks().some((t) => t.readyState === 'live'))
await window2.getByRole('button', { name: 'Cancel' }).click()
check(!(await live(page)), 'Cancel switches the camera off')

// ===== 3. The camera refused, and every width ================================
const refused = await open(false)
await asking(refused).getByText('The camera is not allowed').waitFor()
check(!(await asking(refused).locator('video').count()), 'a refused camera is said in plain words')
await refused.screenshot({ path: `${SHOTS}/scan-refused-390.png` })
for (const [width, height] of [
  [320, 568],
  [844, 390],
  [1280, 800],
]) {
  const wide = await open(true)
  await wide.setViewportSize({ width, height })
  const box = await asking(wide).boundingBox()
  check(
    box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
    `the camera window fits ${width} by ${height}`,
  )
  await wide.screenshot({ path: `${SHOTS}/scan-${width}.png` })
  await wide.close()
}

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
rmSync(film)
finish('scan')
