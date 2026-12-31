// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/inventory.ts: the sums and the words for stock.
 *
 * Why: Anthony, 2026-12-14: 500 given out, 450 sold, 50 left; to get back to
 * 500, give 450. So what to ask the store for is the usual level less what is
 * there, worked out by the app and never by the person at the bar.
 *
 * Every number is kept in the smallest thing that is sold (a bottle, a can, a
 * shot). Crates and whole bottles of spirits are only words for people.
 *
 * Never: keep a part of a unit, or show a number below 0 as stock.
 */
export type StockUnit = {
  // One of it, as sold: bottle, can, pack, shot.
  unit: string
  // How many come together, and what that is called: a crate of 12, a bottle of 25 shots.
  pack_size: number
  pack: string
  // What is sold whole comes in crates or cartons, once somebody has said.
  case_word?: 'crate' | 'carton' | null
  case_size?: number | null
}

// How they come together, in people's words: a bottle of 25 shots, a crate of 12.
export function bundle(u: StockUnit): { word: string; size: number } | null {
  if (u.pack_size > 1) return { word: u.pack, size: u.pack_size }
  return u.case_word && u.case_size && u.case_size > 1
    ? { word: u.case_word, size: u.case_size }
    : null
}

// Bottles, glasses, boxes.
export const plural = (word: string) => `${word}${/(s|x)$/.test(word) ? 'es' : 's'}`
const many = (n: number, word: string) =>
  `${n.toLocaleString('en-GB')} ${n === 1 ? word : plural(word)}`

// 38 bottles.
export const unitWords = (n: number, u: StockUnit) => many(n, u.unit)

// 3 crates and 2 bottles. Under one pack, only the units.
export function packWords(n: number, u: StockUnit): string {
  const b = bundle(u)
  const packs = b ? Math.floor(n / b.size) : 0
  if (!b || !packs) return many(n, u.unit)
  const loose = n - packs * b.size
  return loose ? `${many(packs, b.word)} and ${many(loose, u.unit)}` : many(packs, b.word)
}

// Sold by the shot or the glass, out of a bottle.
export const isPoured = (u: StockUnit) => u.unit === 'shot' || u.unit === 'glass'

// The store hands out bottles and cans one by one, but what is poured only as a
// whole bottle, never as shots or glasses.
export const givenBy = (u: StockUnit) => (isPoured(u) ? u.pack_size : 1)

// What to ask the store for: the usual level less what is there, in what the
// store hands out. Less than a whole bottle of spirits short asks for none.
export function toUsual(here: number, usual: number, u: StockUnit): number {
  const by = givenBy(u)
  return Math.floor(Math.max(0, usual - Math.max(0, here)) / by) * by
}

// A quarter of the usual level or less is low.
export type StockState = 'finished' | 'low' | 'fine'
export function stockState(here: number, usual: number): StockState {
  if (here <= 0) return 'finished'
  return here * 4 <= usual ? 'low' : 'fine'
}

// What should be there now, from the last count.
export type StockDay = { start: number; received: number; sold: number; wasted: number }
export const shouldBe = (d: StockDay) => d.start + d.received - d.sold - d.wasted

// A count, typed as people see it: 2 crates and 5 bottles. Nothing typed is not
// a count of 0: that drink was not counted.
export type Typed = { packs: string; loose: string }
export function countOf(t: Typed | undefined, u: StockUnit): number | null {
  if (!t || (t.packs === '' && t.loose === '')) return null
  return Number(t.packs || 0) * (bundle(u)?.size ?? 1) + Number(t.loose || 0)
}

// Counted against what should be there. What is poured is never exact, so it
// says about.
export function gapWords(should: number, counted: number, u: StockUnit): string {
  const gap = counted - should
  if (gap === 0) return 'As expected'
  return `${isPoured(u) ? 'About ' : ''}${unitWords(Math.abs(gap), u)} ${gap < 0 ? 'short' : 'more'}`
}

// When it was last counted: today at 09:10, yesterday at 23:40, 28 Dec at 23:40.
export function countedWhen(iso: string, zone: string, now = new Date()): string {
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(d)
  const at = new Date(iso)
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
  }).format(at)
  const eve = new Date(`${day(now)}T12:00:00Z`)
  eve.setUTCDate(eve.getUTCDate() - 1)
  if (day(at) === day(now)) return `today at ${time}`
  if (day(at) === eve.toISOString().slice(0, 10)) return `yesterday at ${time}`
  const date = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short' })
  return `${date.format(at)} at ${time}`
}
