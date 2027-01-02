// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/pictures.mjs: a venue's own pictures for its TVs (BUILD 3.2), in
 * a real browser, with a stand-in Supabase and a stand-in Worker.
 *
 * Checks: as the owner, Details says Amara's pictures play until the venue
 * adds its own; Add a picture shrinks a large photo (3000 by 2000) to at
 * most 1920 by 1080 before it leaves the phone, and it shows; a file that
 * is not a picture is refused in plain words, with no ticket asked; titles
 * save; Earlier and Later reorder; Remove takes it off and Removed lists
 * it, with Put back; a label takes 4 and a picture goes in once; an iPhone's
 * picture becomes WebP too. As front desk: the pictures,
 * no tools. The hotel TV plays the venue's own pictures with their titles.
 * Nothing spills sideways at 320 to 1280.
 *
 * Usage: build web/ with NEXT_PUBLIC_SUPABASE_URL set to the testing
 * address, then: node scripts/screens/pictures.mjs [folder for screenshots]
 */
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'
import {
  asking,
  SUPA,
  USER,
  check,
  chromium,
  finish,
  json,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'

const SHOTS = shotsFolder()
// The real site's headers: the converter must be allowed to run.
const site = serve({ headers: true })
const VENUE_ID = '00000000-0000-4000-8000-0000000000b1'

// ===== 1. Test files: a large PNG, and a text file called a picture ==========
function png(width, height, [r, g, b]) {
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (buf) => {
    let c = 0xffffffff
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const sum = Buffer.alloc(4)
    sum.writeUInt32BE(crc(body))
    return Buffer.concat([len, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0)
  head.writeUInt32BE(height, 4)
  head.set([8, 2, 0, 0, 0], 8)
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(width).fill([r, g, b]).flat())])
  const raw = Buffer.concat(Array(height).fill(row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', head),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}
const BIG = `${SHOTS}/test-big.png`
const FAKE = `${SHOTS}/test-fake.png`
writeFileSync(BIG, png(3000, 2000, [15, 59, 46]))
// Four more, each its own picture.
const MORE = [1, 2, 3, 4].map((n) => {
  const file = `${SHOTS}/test-${n}.png`
  writeFileSync(file, png(640, 360, [40 * n, 90, 60]))
  return file
})
writeFileSync(FAKE, 'this is not a picture')

// ===== 2. A stand-in database and Worker =====================================
const VENUE = {
  id: VENUE_ID,
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  wifi_name: null,
  wifi_password: null,
  breakfast_from: null,
  breakfast_to: null,
  lunch_from: null,
  lunch_to: null,
  dinner_from: null,
  dinner_to: null,
  checkout_time: '12:00:00',
  thank_you_minutes: 60,
  currency: 'NGN',
  dial_numbers: [],
}
const db = { role: 'admin', photos: [], tickets: 0, files: new Map(), uploads: [] }
const eq = (url, key) => (url.searchParams.get(key) ?? '').replace(/^eq\./, '')
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const path = url.pathname
  const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: db.role, venue: VENUE }])
  if (path === '/rest/v1/rpc/picture_ticket') {
    const { p_label: label, p_print: print } = req.postDataJSON()
    const same = db.photos.find((p) => p.print === print && !p.archived_at)
    if (same) return json(route, { already: same.label, id: same.id })
    db.tickets++
    const id = uuid(100 + db.tickets)
    db.photos.push({
      id,
      object_key: `venues/${VENUE_ID}/${id}`,
      title: null,
      label,
      print,
      sort_order: db.photos.length,
      state: 'waiting',
      added_at: new Date().toISOString(),
      archived_at: null,
    })
    return json(route, { id, ticket: String(db.tickets).padStart(64, '0') })
  }
  if (path === '/rest/v1/venue_photos' && req.method() === 'PATCH') {
    const p = db.photos.find((x) => x.id === eq(url, 'id'))
    Object.assign(p, req.postDataJSON())
    return json(route, single ? p : [p])
  }
  if (path === '/rest/v1/venue_photos')
    return json(
      route,
      [...db.photos].sort((a, b) => a.sort_order - b.sort_order),
    )
  if (path.startsWith('/rest/v1/')) return json(route, [])
  return json(route, { message: `not stood in: ${path}` }, 404)
}

async function worker(route) {
  const req = route.request()
  const url = new URL(req.url())
  if (url.pathname === '/api/photos' && req.method() === 'PUT') {
    const n = Number(url.searchParams.get('t'))
    const bytes = req.postDataBuffer()
    db.uploads.push({ type: req.headers()['content-type'] ?? '', bytes })
    const p = db.photos[n - 1]
    db.files.set(p.object_key, bytes)
    p.state = 'ready'
    return json(route, { ok: true, key: p.object_key })
  }
  if (url.pathname.startsWith('/api/photos/')) {
    const bytes = db.files.get(url.pathname.slice('/api/photos/'.length))
    if (!bytes) return json(route, { error: 'not_found' }, 404)
    return route.fulfill({ status: 200, body: bytes, contentType: 'image/webp' })
  }
  return json(route, { error: 'not_found' }, 404)
}

// ===== 3. As the owner =======================================================
const browser = await chromium.launch()
const errors = []
async function open(width = 390, height = 844, iphone = false) {
  const context = await browser.newContext({ viewport: { width, height } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  await context.route(`${site.base}/api/**`, worker)
  // As Safari does: asked for WebP, it hands back a PNG.
  if (iphone)
    await context.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.toBlob
      HTMLCanvasElement.prototype.toBlob = function (done, type, q) {
        return real.call(this, done, type === 'image/webp' ? 'image/png' : type, q)
      }
    })
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${site.base}/details/`)
  return { context, page }
}
let { context, page } = await open()
const panel = () => page.locator('section[aria-label="Pictures on the TVs"]')
await panel().waitFor()
check(
  (await panel().innerText()).includes('Until you add some, amaraGUEST’s pictures play.'),
  'with none, it says amaraGUEST’s pictures play',
)

// Nothing goes in without its label.
check(await panel().locator('input[type=file]').isDisabled(), 'no picture before a label')
const into = (label) =>
  panel().getByLabel('Add pictures to', { exact: true }).selectOption({ label })
await into('Pool')

// A file that is not a picture: refused, no ticket asked.
await panel().locator('input[type=file]').setInputFiles(FAKE)
await panel().getByRole('alert').filter({ hasText: 'not a picture' }).waitFor()
check(db.tickets === 0, 'a file that is not a picture is refused before any ticket')

// A large photo: shrunk before it leaves the phone.
await panel().locator('input[type=file]').setInputFiles(BIG)
await panel().getByText('The picture is on the TVs.').waitFor()
const sent = db.uploads[0]
const size = await page.evaluate(
  async (bytes) => {
    const img = await createImageBitmap(new Blob([new Uint8Array(bytes)]))
    return { w: img.width, h: img.height }
  },
  [...sent.bytes],
)
check(size.w <= 1920 && size.h <= 1080, `a 3000 by 2000 photo leaves as ${size.w} by ${size.h}`)
check(/image\/(webp|jpeg)/.test(sent.type), `it leaves as ${sent.type}`)
const shown = panel().locator('img').first()
await shown.waitFor()
check(await shown.evaluate((i) => i.complete && i.naturalWidth > 0), 'the picture shows')

// The same picture again: told, and not sent.
await panel().locator('input[type=file]').setInputFiles(BIG)
await panel().getByText('You have this picture already, under Pool.').waitFor()
check(db.uploads.length === 1, 'the same picture is not uploaded twice')

// Two more at once, then titles and order.
await panel().locator('input[type=file]').setInputFiles(MORE.slice(0, 2))
await panel().getByText('3 of 4').waitFor()
check(
  db.photos.every((p) => p.label === 'pool'),
  'two at once, both under the label',
)
const titles = panel().getByLabel('Title on the TV')
await titles.nth(0).fill('  The pool at dusk ')
await titles.nth(1).fill('Breakfast terrace')
await titles.nth(2).click()
await page.waitForTimeout(400)
check(db.photos[0].title === 'The pool at dusk', 'a title saves, trimmed')
check(db.photos[1].title === 'Breakfast terrace', 'a second title saves')
await panel().getByRole('button', { name: 'Move Breakfast terrace earlier' }).click()
await panel().getByText('The order is saved.').waitFor()
const order = [...db.photos].sort((a, b) => a.sort_order - b.sort_order).map((p) => p.title)
check(
  order[0] === 'Breakfast terrace' && order[1] === 'The pool at dusk',
  `Earlier reorders (${order.join(', ')})`,
)
check(
  !(await panel().getByRole('button', { name: 'Move Breakfast terrace earlier' }).count()),
  'the first picture is not offered Earlier',
)
await page.waitForTimeout(500)
await page.screenshot({ path: `${SHOTS}/q1-pictures-390.png`, fullPage: true })

// Remove: asks first; Cancel keeps it; then off the list, into Removed.
await panel().getByRole('button', { name: 'Remove' }).first().click()
check(
  (await asking(page).innerText()).includes('Remove this picture?'),
  'Remove asks first, in the middle',
)
await asking(page).getByRole('button', { name: 'Cancel' }).click()
check((await panel().innerText()).includes('3 of 4'), 'Cancel keeps the picture')
await panel().getByRole('button', { name: 'Remove' }).first().click()
await asking(page).getByRole('button', { name: 'Remove', exact: true }).click()
await panel().getByText('Removed. It is in Removed for 30 days.').waitFor()
// The words come a moment before the fresh list.
await panel()
  .getByText('2 of 4')
  .waitFor({ timeout: 5000 })
  .catch(() => {})
check((await panel().innerText()).includes('2 of 4'), 'Remove takes it off')
await page.goto(`${site.base}/removed/`)
const removed = page.locator('section[aria-label="Removed"]')
await removed.getByText('Breakfast terrace').waitFor()
check(
  (await removed.innerText()).toLowerCase().includes('pictures'),
  'Removed lists it under Pictures',
)
await removed
  .getByRole('button', { name: /Put back/ })
  .first()
  .click()
await page.waitForTimeout(500)
check(!db.photos.find((p) => p.title === 'Breakfast terrace').archived_at, 'Put back returns it')
await context.close()

// Four under a label: no Add, and it says why. Another label still takes one.
;({ context, page } = await open(390, 844, true))
await into('Pool (3)')
await panel().locator('input[type=file]').setInputFiles(MORE[2])
await panel().getByText('4 of 4').waitFor()
check(!(await panel().locator('input[type=file]').count()), 'at 4 a label takes no more')
check((await panel().innerText()).includes('Remove one to add another.'), 'and it says why')
check(
  db.uploads.at(-1).type === 'image/webp' &&
    db.uploads.at(-1).bytes.subarray(8, 12).toString() === 'WEBP',
  `an iPhone’s picture leaves as WebP too (${db.uploads.at(-1).type})`,
)
await into('Gym')
await panel().locator('input[type=file]').setInputFiles(MORE[3])
await panel().getByText('1 of 4').waitFor()
check(db.photos.at(-1).label === 'gym', 'another label still takes one')
// Its label can be changed.
await panel().getByLabel('Label of picture 1').last().selectOption({ label: 'Lobby' })
await panel().getByText('Moved to Lobby.').waitFor()
check(db.photos.at(-1).label === 'lobby', 'a picture moves to another label')
await page.waitForTimeout(400)
await page.screenshot({ path: `${SHOTS}/q3-labels-390.png`, fullPage: true })
await context.close()

// ===== 4. As front desk ======================================================
db.role = 'front_desk'
;({ context, page } = await open())
await page.getByText('What guests are told').waitFor()
check(
  (await panel().count()) === 0,
  'front desk does not see the pictures, which only admin changes',
)
await context.close()
db.role = 'admin'

// ===== 5. Nothing spills sideways ============================================
for (const width of [320, 768, 1280]) {
  ;({ context, page } = await open(width, 900))
  await panel().locator('img').first().waitFor()
  const spill = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  check(spill <= 0, `nothing spills sideways at ${width} (${spill})`)
  const over = await panel().evaluate((p) =>
    [...p.querySelectorAll('li')].some((li) => {
      const next = li.nextElementSibling?.getBoundingClientRect()
      const me = li.getBoundingClientRect()
      const wide = [...li.querySelectorAll('*')].some(
        (e) =>
          e.checkVisibility() &&
          !e.closest('[aria-hidden]') &&
          e.getBoundingClientRect().right > me.right + 1,
      )
      return wide || (next && next.top < me.bottom && next.left < me.right)
    }),
  )
  check(!over, `no picture lies over the next one at ${width}`)
  if (width === 1280) {
    await page.waitForTimeout(500)
    await panel().screenshot({ path: `${SHOTS}/q2-pictures-1280.png` })
  }
  await context.close()
}

// ===== 6. The hotel TV plays them ============================================
const tv = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
await tv.addInitScript(() => localStorage.setItem('amara-guest-tv-token', 'tv1'.padEnd(43, 'x')))
const live = db.photos.filter((p) => !p.archived_at).slice(0, 2)
await tv.route(`${site.base}/api/**`, async (route) => {
  const path = new URL(route.request().url()).pathname
  if (path === '/api/tv/me')
    return json(route, {
      paired: true,
      venue: { name: 'The Palm Court' },
      room: { number: '101', name: null },
      welcome: null,
    })
  if (path === '/api/tv/show')
    return json(route, {
      kind: 'hotel',
      thankYouMinutes: 60,
      currency: 'NGN',
      details: { wifiName: null, wifiPassword: null, dial: [] },
      photos: live.map((p, i) => ({
        key: p.object_key,
        title: i === 0 ? 'The pool at dusk' : null,
      })),
      dishes: [],
    })
  return worker(route)
})
page = await tv.newPage()
page.on('pageerror', (e) => errors.push(e.message))
await page.clock.install()
await page.goto(`${site.base}/tv/`)
await page.getByRole('region', { name: 'Welcome' }).waitFor()
await page.clock.runFor(8500)
await page.getByRole('heading', { name: 'The pool at dusk' }).waitFor()
const bg = await page
  .locator('[aria-hidden="true"][style*="background-image"]')
  .first()
  .getAttribute('style')
check(bg.includes(`/api/photos/${live[0].object_key}`), 'the TV plays the venue’s own picture')
await page.clock.runFor(12500)
check(
  (await page.getByRole('region').first().getAttribute('aria-label')) === 'Picture 2',
  'a picture with no title shows no words',
)
check(!(await page.getByText('Make yourself at home').count()), 'Amara’s pictures no longer play')
await tv.close()

check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('pictures')
