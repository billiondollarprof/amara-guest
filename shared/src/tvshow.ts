// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvshow.ts: what a restaurant's TV shows, in what order, and when it is
 * time to thank the room. Pure rules, so they are tested on their own
 * (tvshow.test.ts) and the TV page only draws.
 *
 * Why: Anthony, 2026-12-14: the screens show the dishes "with their
 * prices", and thank the room "once in one hour" by default, a setting
 * the restaurant can change. His TV design shows one page at a time with
 * a big title and a small word above it.
 *
 * Never: name a guest. The thank-you is for the whole room.
 */
import { sortSections } from './menu'

// ===== 1. Shapes =============================================================
export type ShowDish = {
  section: string
  name: string
  priceMinor: number | null
  note: string | null
  // Its picture's key, once the restaurant added one.
  photo?: string | null
}

// One page of the menu: a section, and at most DISHES_PER_PAGE of its dishes.
// "part" counts pages of one long section (1 of 2), so the title can say so.
export type MenuPage = { section: string; dishes: ShowDish[]; part: number; parts: number }

// How long each page holds, in seconds, read from across a room.
export const BRAND_SECONDS = 8
export const PAGE_SECONDS = 12
export const THANK_YOU_SECONDS = 45
// The hotel's Private Opinions card holds about 3 minutes (PLAN.md item 5).
export const STAY_CARD_SECONDS = 180
export const DISHES_PER_PAGE = 5

// ===== 2. The menu, as pages =================================================
// Sections in meal order (sortSections), dishes in the order the restaurant
// set, and a long section split into pages of DISHES_PER_PAGE.
export function menuPages(dishes: ShowDish[], perPage = DISHES_PER_PAGE): MenuPage[] {
  const pages: MenuPage[] = []
  for (const section of sortSections(dishes.map((d) => d.section))) {
    const mine = dishes.filter((d) => d.section === section)
    const parts = Math.ceil(mine.length / perPage)
    for (let part = 1; part <= parts; part++) {
      const dishesHere = mine.slice((part - 1) * perPage, part * perPage)
      pages.push({ section, dishes: dishesHere, part, parts })
    }
  }
  return pages
}

// ===== 3. Is it time to thank the room? ======================================
// lastAt: when the thank-you last showed on this TV (milliseconds), or null
// if never. A TV that has never shown it waits one interval from when it
// started, so it does not thank an empty room the moment it is switched on.
export function thanksDue(lastAt: number, now: number, everyMinutes: number): boolean {
  return now - lastAt >= everyMinutes * 60_000
}

// The thank-you's words (Anthony's own, 2026-12-14), split into a question
// and a line, the way his TV design sets them.
export const THANK_YOU_WORDS = {
  eyebrow: 'Private Opinions',
  title: 'We appreciate your personal opinions.',
  line: 'It helps us improve how we serve you. If you have anything to let us know, any concerns, please scan the QR code on the screen.',
  small: 'Private · Takes under a minute · No app needed',
}

// The hotel TV's card (TV-APP.md loop item 4). It asks first, then offers
// (Anthony, 2026-12-28: "it leads with the question on trying to know how they
// are doing ... just say if they need anything else, they can order directly
// from the QR code").
export const STAY_CARD_WORDS = {
  eyebrow: 'We would love to hear from you',
  title: 'How are you doing so far?',
  tell: 'Tell us how it is going',
  tellLine: 'A Private Opinion, good or bad',
  need: 'Need anything else?',
  needLine: 'Order it from the same QR code',
  scan: 'Scan with your phone',
}

// Beside the code on an area's TV, all the time.
export const AREA_CODE_WORDS = { title: 'How is everything?', line: 'Scan to tell us' }
