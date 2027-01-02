// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/addresses.ts: the site's addresses, and which page lives on which.
 * The one place they are written for the app and the Worker (wrangler.jsonc
 * has to repeat them for Cloudflare).
 *
 * Why: Anthony, 2027-01-01: the marketing page on amaraguest.com, the app on
 * app.amaraguest.com, the TV on tv.amaraguest.com. So a TV's square code must
 * lead staff to the app and a guest to amaraguest.com. Amara Private changes
 * this file and nothing else.
 *
 * Never: send anybody to an address that is not in this list. Testing, this
 * computer and workers.dev are not in it, and stay where they are.
 */

// ===== 1. The addresses ======================================================
export const SITE = 'https://amaraguest.com'
export const APP = 'https://app.amaraguest.com'
export const TV = 'https://tv.amaraguest.com'
// Typed out of habit: goes to SITE.
const WWW = 'https://www.amaraguest.com'
// The first address, still open: TVs were paired on it.
const FIRST = 'https://amaraguest.stellaxafe.com'
const LIVE = [SITE, APP, TV, WWW, FIRST]

// The same hotel's data, whichever of our live addresses it is opened on.
export const sameSite = (a: string, b: string) => a === b || (LIVE.includes(a) && LIVE.includes(b))

// ===== 2. Where each kind of person goes =====================================
// here: the address of the page that asks, such as location.origin.
export const appAddress = (here: string) => (LIVE.includes(here) ? APP : here)
export const guestAddress = (here: string) => (LIVE.includes(here) ? SITE : here)
export const tvAddressFor = (here: string) => (LIVE.includes(here) ? TV : here)

// ===== 3. A page asked for on the wrong address ==============================
// The staff screens, as in web/app/(staff). addresses.test.ts reads that folder
// and wrangler.jsonc, so a new screen cannot be forgotten here.
export const STAFF = [
  'admin',
  'automations',
  'check-ins',
  'details',
  'gold-list',
  'history',
  'home',
  'in-house',
  'inventory',
  'menu',
  'opinions',
  'removed',
  'requests',
  'rooms',
  'services',
  'sign-in',
  'team',
  'tvs',
]

// Where this page should be opened instead, or null when it is right here.
export function rightPlace(asked: URL): string | null {
  const first = asked.pathname.split('/')[1] ?? ''
  const go = (origin: string, path = asked.pathname) => `${origin}${path}${asked.search}`
  // Typed without https: the safe one first.
  const safe = `https://${asked.host}`
  if (asked.protocol === 'http:' && LIVE.includes(safe))
    return rightPlace(new URL(go(safe))) ?? go(safe)
  const { origin } = asked
  if (origin === WWW) return rightPlace(new URL(go(SITE))) ?? go(SITE)
  if (origin !== SITE && origin !== APP && origin !== TV) return null
  if (first === '') {
    if (origin === APP) return go(APP, '/home/')
    return origin === TV ? go(TV, '/tv/') : null
  }
  const home = STAFF.includes(first) ? APP : first === 'tv' ? TV : first === 'o' ? SITE : origin
  return home === origin ? null : go(home)
}
