// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/lib.mjs: what the screen checks share: serving the built site as
 * Cloudflare does, a made up signed in person, and PASS and FAIL lines.
 *
 * Never: point at a real database. Everything Supabase answers is stood in.
 */
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs'
import { join, extname } from 'node:path'
import { createRequire } from 'node:module'
import { faintSeen, watched } from './words.mjs'

const playwright = createRequire(import.meta.url)('playwright')
// LOOK=dark (or light) before any check runs it in that look and measures
// every word it passes (words.mjs).
// The background script (web/offline-sw.js) stays out, so every check sees the
// build it was given, unless it asks: { serviceWorkers: 'allow' }.
const plain = {
  async launch(options) {
    const browser = await playwright.chromium.launch(options)
    const fresh = browser.newContext.bind(browser)
    browser.newContext = (o = {}) => fresh({ serviceWorkers: 'block', ...o })
    return browser
  },
}
export const chromium = process.env.LOOK ? watched(plain, process.env.LOOK) : plain
export const SUPA = 'https://nohdmnlvvadxcrfmyomi.supabase.co'
export const USER = {
  id: '00000000-0000-0000-0000-0000000000a1',
  email: 'owner@hotel.test',
  aud: 'authenticated',
  role: 'authenticated',
}

// ===== 1. PASS and FAIL ======================================================
let failures = 0
export function check(ok, what) {
  console.log(`${ok ? 'PASS' : 'FAIL'}: ${what}`)
  if (!ok) failures++
}
export function finish(name) {
  for (const line of faintSeen) check(false, line)
  console.log(failures ? `${failures} failed` : `every ${name} check passed`)
  process.exit(failures ? 1 : 0)
}
export function shotsFolder() {
  const folder = process.argv[2] || '/tmp/amara-shots'
  mkdirSync(folder, { recursive: true })
  return folder
}

// ===== 2. The built site, served as Cloudflare does ==========================
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
}
// headers: send the same security headers as the real site, for a check that
// must prove the browser allows something (the camera).
export function serve({ headers = false } = {}) {
  const out = new URL('../../web/out/', import.meta.url).pathname
  const extra = headers
    ? Object.fromEntries(
        readFileSync(join(out, '_headers'), 'utf8')
          .split('\n')
          .filter((line) => /^\s+[\w-]+: /.test(line))
          .map((line) =>
            line
              .trim()
              .split(/: (.*)/s)
              .slice(0, 2),
          ),
      )
    : {}
  let down = false
  const server = createServer((req, res) => {
    // No network: the line drops, as it does on a phone.
    if (down) return req.socket.destroy()
    let path = join(out, decodeURIComponent(req.url.split('?')[0]))
    if (existsSync(path) && statSync(path).isDirectory()) path = join(path, 'index.html')
    if (!existsSync(path)) path = join(out, '404.html')
    res.writeHead(200, {
      ...extra,
      'content-type': TYPES[extname(path)] || 'application/octet-stream',
    })
    res.end(readFileSync(path))
  }).listen(0)
  return {
    base: `http://127.0.0.1:${server.address().port}`,
    close: () => server.close(),
    cut: (now) => (down = now),
  }
}

// ===== 3. A made up session ==================================================
export function token(user = USER, signedInAt = Math.floor(Date.now() / 1000)) {
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const now = Math.floor(Date.now() / 1000)
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: user.id, email: user.email, exp: now + 3600, role: 'authenticated', amr: [{ method: 'otp', timestamp: signedInAt }] })}.sig`
}
export function session(user = USER) {
  const now = Math.floor(Date.now() / 1000)
  return {
    access_token: token(user),
    refresh_token: 'r1',
    expires_in: 3600,
    expires_at: now + 3600,
    token_type: 'bearer',
    user,
  }
}

// Open the app already signed in and unlocked, as after the PIN.
export async function signedIn(context, base, user = USER) {
  await context.addInitScript(
    ([s]) => {
      if (!localStorage.getItem('amara-guest-auth'))
        localStorage.setItem('amara-guest-auth', JSON.stringify(s))
      localStorage.setItem('amara-guest-last-use', String(Date.now()))
      sessionStorage.setItem('amara-guest-unlocked', '1')
    },
    [session(user)],
  )
}

export function json(route, data, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(data) })
}

// A save as it reaches the database (save_once), with the names its own
// function has: { p_action, p_key, p_waited, p_lines, p_new, ... }.
export function savedOnce(request) {
  const { p_args, ...rest } = JSON.parse(request.postData())
  const args = Object.entries(p_args).map(([k, v]) => [k === 'fresh' ? 'p_new' : `p_${k}`, v])
  return { ...rest, ...Object.fromEntries(args) }
}

// Opens the menu icon at the top right and presses one item in it
// (Details, Removed, Services, Automations, Lock screen, Sign out).
export async function fromMenu(page, name) {
  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page
    .getByRole('menu', { name: 'Menu' })
    .getByRole('menuitem', { name, exact: true })
    .click()
}

// Open a tab of Admin the way staff do: the Admin button, then the row of
// tabs on a computer or the Show drop down on a phone.
export async function fromAdmin(page, tab) {
  await page.getByRole('link', { name: 'Admin', exact: true }).filter({ visible: true }).click()
  await page.getByRole('heading', { level: 1, name: 'Admin' }).waitFor()
  const button = page.getByRole('tab', { name: tab, exact: true })
  if (await button.isVisible()) await button.click()
  else await page.getByLabel('Show', { exact: true }).selectOption({ label: tab })
  await page.getByRole('tabpanel', { name: tab, exact: true }).waitFor()
}

// ===== One of a few choices (web/lib/ui/Pick.tsx) ============================
// A row of buttons where it fits on one line, a drop down where it does not.
// These two press and read whichever one is on the screen, as staff would.
export async function choose(scope, option) {
  const button = scope.getByRole('button', { name: option, exact: true })
  const radio = scope.getByRole('radio', { name: option, exact: true })
  const page = scope.page ? scope.page() : scope
  const list = scope.locator('select').filter({
    has: page.locator('option').getByText(option, { exact: true }),
  })
  const either = button.or(radio).or(list).filter({ visible: true }).first()
  await either.waitFor()
  if ((await either.evaluate((e) => e.tagName)) !== 'SELECT') return either.click()
  const value = await either.evaluate(
    (e, words) =>
      [...e.options].find((o) =>
        typeof words === 'string'
          ? o.label === words
          : new RegExp(words.source, words.flags).test(o.label),
      ).value,
    option,
  )
  await either.selectOption(value)
}
// The words of the choice that is picked, or '' when nothing is.
export async function chosen(scope, group) {
  const box = scope.getByLabel(group, { exact: true }).filter({ visible: true }).first()
  await box.waitFor()
  return box.evaluate((e) => {
    if (e.tagName === 'SELECT') return e.value ? e.selectedOptions[0].label : ''
    const on = e.querySelector('[aria-pressed=true], [aria-checked=true], [aria-selected=true]')
    return on ? on.innerText : ''
  })
}

// ===== Rows of quick buttons (Anthony, 2026-12-28; picks.mjs) ================
// What is wrong with the rows of choices on the screen now: more than 3 on a
// phone, a second line, past the edge, a drop down with no triangle.
export async function wrongRows(page) {
  return page.evaluate(rowFaults, page.viewportSize().width < 600)
}
function rowFaults(phone) {
  const SET = 'button[aria-pressed], button[role=radio], button[role=tab], [class*="choice"]'
  const rows = new Map()
  for (const b of document.querySelectorAll(SET)) {
    if (b.tagName !== 'BUTTON' || !b.checkVisibility({ visibilityProperty: true })) continue
    rows.set(b.parentElement, [...(rows.get(b.parentElement) ?? []), b])
  }
  const wrong = []
  for (const [row, buttons] of rows) {
    const words = buttons.map((b) => b.innerText).join(', ')
    if (phone && buttons.length > 3) wrong.push(`${buttons.length} buttons on a phone: ${words}`)
    const at = buttons.map((b) => b.getBoundingClientRect())
    if (new Set(at.map((r) => Math.round(r.top))).size > 1) wrong.push(`two lines: ${words}`)
    const edge = row.parentElement.getBoundingClientRect()
    if (at.some((r) => r.right > edge.right + 1)) wrong.push(`past the edge: ${words}`)
  }
  for (const s of document.querySelectorAll('select'))
    if (s.checkVisibility() && getComputedStyle(s).backgroundImage === 'none')
      if (!s.closest('header')) wrong.push(`a drop down with no triangle: ${s.id || s.ariaLabel}`)
  return wrong
}

// ===== The PIN before a hard to undo action (20261216050000_pin_actions) =====
// The made up PIN every stand-in accepts.
export const PIN = '2580'

// The stand-in database's answer to the PIN: null when it is right (go on
// and act), else the one word the real database answers.
export function pinWord(body) {
  if (body?.p_pin === PIN) return null
  if (body?.p_pin === '0000') return 'locked'
  return 'wrong_pin'
}

// Types the PIN into the window in the middle; four digits send it at once.
export async function typePin(page, pin = PIN) {
  const box = page.getByLabel('Your PIN')
  await box.waitFor()
  await box.fill(pin)
}

// The "are you sure?" window that floats in the middle (lib/ui/FloatingWindow).
export function asking(page) {
  return page.getByRole('alertdialog')
}

// ===== Nothing wraps (OPEN 60) ===============================================
// Every amount of money inside the element: the ones whose text breaks onto
// a second line. Measured on the text itself (a Range), not on its box, so a
// wide box with the amount on one line passes and a split amount does not.
// Anthony, 2026-12-16: "an amount of money that is taking 2 lines on the
// mobile screen ... It doesn't usually look good."
export async function wrappedMoney(locator) {
  return locator.evaluate((root) => {
    const found = []
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent
      for (const match of text.matchAll(/[₦$£€]\s?[\d,]+(\.\d+)?/g)) {
        const range = document.createRange()
        range.setStart(node, match.index)
        range.setEnd(node, match.index + match[0].length)
        const tops = new Set(
          [...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)),
        )
        if (tops.size > 1) found.push(match[0])
      }
    }
    return found
  })
}

// Every element inside that matches the selector: the ones whose own text
// takes more than one line. For labels, names and short lines (OPEN 60).
export async function wrappedText(locator, selector) {
  return locator.evaluate((root, sel) => {
    const found = []
    for (const el of root.querySelectorAll(sel)) {
      // Only the words themselves, not the boxes around them.
      const rects = []
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue
        const range = document.createRange()
        range.selectNodeContents(node)
        rects.push(...[...range.getClientRects()].filter((r) => r.width > 0))
      }
      // A new line starts more than half a line below the first.
      const first = Math.min(...rects.map((r) => r.top))
      const tall = Math.max(...rects.map((r) => r.height), 0)
      if (rects.some((r) => r.top - first > tall / 2))
        found.push(el.textContent.trim().slice(0, 40))
    }
    return found
  }, selector)
}

// Text that runs past its own box (OPEN 60): a figure or a name wider than
// the space it has, which spills over its neighbours or the card's edge.
// Cut with an ellipsis on purpose is fine; spilling is not. Runs in the page.
export function spilledText() {
  const out = []
  const root = document.querySelector('main') ?? document.body
  for (const el of root.querySelectorAll('*')) {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!own) continue
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    if (style.textOverflow === 'ellipsis') continue
    // Kept for screen readers only (1px, clipped): nobody sees it spill.
    if (style.clipPath !== 'none' || el.getBoundingClientRect().width <= 1) continue
    // A block (or grid, flex) box: its text is wider than the box.
    if (style.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
      out.push(el.textContent.trim().slice(0, 40))
      continue
    }
    // An inline piece: it ends past its parent's right edge.
    if (style.display === 'inline' && el.parentElement) {
      const parent = el.parentElement.getBoundingClientRect()
      if (el.getBoundingClientRect().right > parent.right + 1)
        out.push(el.textContent.trim().slice(0, 40))
    }
  }
  return out
}

// All three at once, for any script's widths loop (OPEN 60): amounts that
// break, names and figures that take 2 lines, and text spilling its box.
const ONE_LINE =
  'dd, b, strong, [class*="amount"], [class*="Name"], [class*="name"], [class*="number"], [class*="Number"], [class*="figure"]'
export async function layoutWordFaults(page) {
  const body = page.locator('body')
  return [
    ...(await wrappedMoney(body)).map((m) => `the amount ${m} takes 2 lines`),
    ...(await wrappedText(body, ONE_LINE)).map((t) => `"${t}" takes 2 lines`),
    ...(await page.evaluate(spilledText)).map((t) => `"${t}" runs past its box`),
  ]
}

// Runs in the page (OPEN 64): text cut with "…" must be money-free and must
// open on a tap (lib/ui/Cut.tsx marks it data-cut). The top bar may cut the
// venue's and the signed in person's name, as Rhema's does.
export function cutFaults() {
  const faults = []
  for (const el of document.querySelectorAll('main *, [role="dialog"] *')) {
    const look = getComputedStyle(el)
    if (look.textOverflow !== 'ellipsis' || el.scrollWidth <= el.clientWidth + 1) continue
    const words = (el.textContent ?? '').trim().slice(0, 40)
    if (/[₦$£€]\s?\d/.test(el.textContent ?? ''))
      faults.push(`an amount is cut with "…": "${words}"`)
    else if (!el.hasAttribute('data-cut')) faults.push(`"${words}" is cut and cannot be opened`)
  }
  return faults
}

// Home's heading: any of the greetings (shared/src/staff-greeting.ts), with
// or without a name. Checks wait on it to know Home is on screen.
export const HOME_HEADING =
  /^(Good (morning|afternoon|evening)|Good to (see|have) you|Welcome back|Nice to (see|meet) you|Hello|There you are|Night owl|Working late)\b/
