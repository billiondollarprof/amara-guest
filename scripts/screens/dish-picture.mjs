// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/dish-picture.mjs: a dish's own picture in its window on the Menu.
 * Add one (it leaves shrunk, for that dish, and shows), a file that is not a
 * picture is refused, no connection says so, a second dish with the same
 * picture sends nothing, Remove it takes it off, after a refresh
 * too. Then sharpness: an edge in a big photo
 * arrives crisper than plain shrinking leaves it, and a flat wall stays flat.
 */
import { writeFileSync } from 'node:fs'
import {
  SUPA,
  USER,
  check,
  chromium,
  finish,
  json,
  layoutWordFaults,
  serve,
  shotsFolder,
  signedIn,
} from './lib.mjs'

const SHOTS = shotsFolder()
const site = serve()
const id = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`
const VENUE = {
  id: id(700),
  name: 'The Palm Court',
  kind: 'hotel',
  timezone: 'Africa/Lagos',
  currency: 'NGN',
  dial_numbers: [],
  booking_payment: 'none',
}
const dish = (n, name) => ({
  id: id(n),
  venue_id: VENUE.id,
  section: 'Mains',
  name,
  price_minor: 450000,
  note: null,
  sold_out: false,
  sort_order: n,
  archived_at: null,
  department: 'kitchen',
  photo_id: null,
  photo: null,
})
const db = {
  role: 'admin',
  dishes: [dish(10, 'Jollof rice'), dish(11, 'Pepper soup')],
  tickets: [],
  prints: new Map(),
  uploads: [],
  offline: false,
}

// ===== 1. The stand-ins =======================================================
async function supabase(route) {
  const req = route.request()
  const url = new URL(req.url())
  const path = url.pathname
  const body = req.postData() ? JSON.parse(req.postData()) : null
  const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
  if (path === '/auth/v1/user') return json(route, USER)
  if (path === '/rest/v1/rpc/my_pin_state') return json(route, 'set')
  if (path === '/rest/v1/venue_members') return json(route, [{ role: db.role, venue: VENUE }])
  if (path === '/rest/v1/departments')
    return json(route, [{ job: 'kitchen', name: 'Kitchen', dial: null }])
  const put = (d, key) =>
    Object.assign(d, { photo_id: key, photo: { object_key: key, archived_at: null } })
  if (path === '/rest/v1/rpc/picture_ticket') {
    const d = db.dishes.find((x) => x.id === body.p_dish_id)
    const there = db.prints.get(body.p_print)
    if (there) {
      put(d, there)
      return json(route, { already: 'dish', id: there })
    }
    db.tickets.push({ ...body, d, put })
    return json(route, { id: id(900), ticket: String(db.tickets.length).padStart(64, '0') })
  }
  if (path === '/rest/v1/dishes') {
    const want = (url.searchParams.get('id') ?? '').replace(/^eq\./, '')
    const one = db.dishes.find((d) => d.id === want)
    if (req.method() === 'PATCH') {
      Object.assign(one, body)
      if (body.photo_id === null) one.photo = null
    }
    return json(route, one ? (single ? one : [one]) : db.dishes)
  }
  if (path.startsWith('/rest/v1/')) return json(route, [])
  return json(route, { message: `not stood in: ${path}` }, 404)
}
async function worker(route) {
  const req = route.request()
  const url = new URL(req.url())
  if (url.pathname === '/api/photos' && req.method() === 'PUT') {
    if (db.offline) return route.abort('internetdisconnected')
    const t = db.tickets[Number(url.searchParams.get('t')) - 1]
    const key = `venues/x/${db.uploads.length}`
    db.uploads.push(req.postDataBuffer())
    db.prints.set(t.p_print, key)
    t.put(t.d, key)
    return json(route, { ok: true })
  }
  if (url.pathname.startsWith('/api/photos/'))
    return route.fulfill({
      body: db.uploads[Number(url.pathname.split('/').at(-1))],
      contentType: 'image/webp',
    })
  return json(route, { ok: true })
}

const browser = await chromium.launch()
const errors = []
async function open(width = 390) {
  const context = await browser.newContext({ viewport: { width, height: 844 } })
  await signedIn(context, site.base)
  await context.route(`${SUPA}/**`, supabase)
  await context.route(`${site.base}/api/**`, worker)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(`${site.base}/menu/`)
  await page.getByText('Jollof rice').first().waitFor()
  return { context, page }
}
const windowOf = async (page, name) => {
  await page
    .getByRole('button', { name: new RegExp(name) })
    .first()
    .click()
  const win = page.getByRole('dialog', { name })
  await win.waitFor()
  return win
}

// ===== 2. A big photo with one edge and a flat wall ===========================
// Left half dark, right half light, softened over 4 dots as a lens does.
let { context, page } = await open()
const made = await page.evaluate(async () => {
  const c = document.createElement('canvas')
  c.width = 3840
  c.height = 2160
  const pen = c.getContext('2d')
  const slope = pen.createLinearGradient(1918, 0, 1922, 0)
  slope.addColorStop(0, 'rgb(90,70,50)')
  slope.addColorStop(1, 'rgb(190,170,150)')
  pen.fillStyle = slope
  pen.fillRect(0, 0, 3840, 2160)
  return c.toDataURL('image/png').split(',')[1]
})
const BIG = `${SHOTS}/dish-big.png`
const FAKE = `${SHOTS}/dish-fake.png`
writeFileSync(BIG, Buffer.from(made, 'base64'))
writeFileSync(FAKE, 'this is not a picture')

// ===== 3. Refused, no connection, then added ==================================
let win = await windowOf(page, 'Jollof rice')
const file = () => win.locator('input[type=file]')
await file().setInputFiles(FAKE)
await win.getByRole('alert').filter({ hasText: 'not a picture' }).waitFor()
check(db.tickets.length === 0, 'a file that is not a picture asks for nothing')
db.offline = true
await file().setInputFiles(BIG)
await win.getByRole('alert').filter({ hasText: 'No connection' }).waitFor()
check((await win.locator('img').count()) === 0, 'no connection says so, and shows no picture')
db.offline = false
await page.screenshot({ path: `${SHOTS}/dp0-none-390.png` })
await file().setInputFiles(BIG)
await win.getByRole('img', { name: 'Jollof rice' }).waitFor()
check(db.uploads.length === 1 && db.tickets.at(-1).p_label === 'dish', 'it goes up as a dish')
check(db.tickets.at(-1).p_dish_id === id(10), 'for the dish whose window is open')
await page.waitForTimeout(400)
await page.screenshot({ path: `${SHOTS}/dp1-added-390.png` })

// ===== 4. Sharp: the edge is crisper than plain shrinking, the wall is flat ===
const row = await page.evaluate(
  async ([sent, big]) => {
    const line = async (blob) => {
      const img = await createImageBitmap(blob)
      const c = document.createElement('canvas')
      c.width = 1920
      c.height = 1080
      const pen = c.getContext('2d')
      pen.imageSmoothingQuality = 'high'
      pen.drawImage(img, 0, 0, 1920, 1080)
      return [...pen.getImageData(0, 540, 1920, 1).data].filter((_, i) => i % 4 === 0)
    }
    const from = (s) => fetch(`data:image/png;base64,${s}`).then((r) => r.blob())
    return { sent: await line(await from(sent)), plain: await line(await from(big)) }
  },
  [db.uploads[0].toString('base64'), made],
)
const steepest = (l) => Math.max(...l.slice(940, 980).map((v, i, a) => (i ? v - a[i - 1] : 0)))
check(
  steepest(row.sent) > steepest(row.plain) * 1.1,
  `the edge is crisper (${steepest(row.sent)} against ${steepest(row.plain)})`,
)
const wall = row.sent.slice(100, 800)
check(Math.max(...wall) - Math.min(...wall) <= 3, 'a flat wall stays flat')

// ===== 5. The same picture for another dish, and taking it off ================
await win.getByRole('button', { name: 'Close', exact: true }).click()
win = await windowOf(page, 'Pepper soup')
await file().setInputFiles(BIG)
await win.getByRole('img', { name: 'Pepper soup' }).waitFor()
check(db.uploads.length === 1, 'the same picture for another dish is not sent again')
await win.getByRole('button', { name: 'Remove it' }).click()
await win.getByText('Add a picture').waitFor()
check(Boolean(db.dishes[0].photo), 'the other dish keeps its picture')
await page.reload()
win = await windowOf(page, 'Pepper soup')
check((await win.locator('img').count()) === 0, 'after a refresh it is still off')
await context.close()

// ===== 6. Widths ==============================
for (const width of [320, 1280]) {
  ;({ context, page } = await open(width))
  win = await windowOf(page, 'Jollof rice')
  await win.locator('img').waitFor()
  await page.waitForTimeout(400)
  const faults = await layoutWordFaults(page)
  check(faults.length === 0, `nothing wraps or spills at ${width} (${faults.join(' | ')})`)
  await page.screenshot({ path: `${SHOTS}/dp2-window-${width}.png` })
  await context.close()
}
check(errors.length === 0, `no page errors (${errors.join(' | ')})`)
await browser.close()
site.close()
finish('dish picture')
