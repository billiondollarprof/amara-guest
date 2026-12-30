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
}

// Bottles, glasses, boxes.
export const plural = (word: string) => `${word}${/(s|x)$/.test(word) ? 'es' : 's'}`
const many = (n: number, word: string) =>
  `${n.toLocaleString('en-GB')} ${n === 1 ? word : plural(word)}`

// 38 bottles.
export const unitWords = (n: number, u: StockUnit) => many(n, u.unit)

// 3 crates and 2 bottles. Under one pack, only the units.
export function packWords(n: number, u: StockUnit): string {
  const packs = u.pack_size > 1 ? Math.floor(n / u.pack_size) : 0
  const loose = n - packs * u.pack_size
  if (!packs) return many(n, u.unit)
  return loose ? `${many(packs, u.pack)} and ${many(loose, u.unit)}` : many(packs, u.pack)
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
