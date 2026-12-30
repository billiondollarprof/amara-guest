// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/stock-setup.ts: how many shots or glasses one bottle gives, suggested
 * from the size on its label.
 *
 * Why: Anthony, 2026-12-30: "one bottle of spirit, the system is suggesting
 * maybe it usually contains about 10 shots ... some restaurants sell by glass,
 * they can still sell bottle." Asked once for each drink, as the pharmacy app
 * asks how many are in a card.
 *
 * The measures come from the UK's rules for selling by the glass
 * (gov.uk, Weights and measures: Specified quantities) and the 30 ml and
 * 150 ml pours bars also use. Nigeria's own measure was not found, so a
 * suggestion is never locked.
 *
 * Never: save a suggestion the person has not seen.
 */
import { isPoured, type StockUnit } from './inventory'

export type PouredKind = 'spirit' | 'wine'
type Measures = { unit: 'shot' | 'glass'; bottles: number[]; pours: number[]; usual: number }

// Everything in ml.
export const MEASURES: Record<PouredKind, Measures> = {
  spirit: { unit: 'shot', bottles: [350, 700, 750, 1000], pours: [25, 30, 35, 50], usual: 25 },
  wine: { unit: 'glass', bottles: [375, 750, 1500], pours: [125, 150, 175], usual: 150 },
}

// 70 cl, 37.5 cl, 1 litre: as the label says it.
export function sizeWords(ml: number): string {
  if (ml < 1000) return `${ml / 10} cl`
  return `${ml / 1000} ${ml === 1000 ? 'litre' : 'litres'}`
}

// Whole pours only: what is left at the bottom is not a shot.
export const suggestPours = (bottle_ml: number, pour_ml: number) =>
  bottle_ml > 0 && pour_ml > 0 ? Math.floor(bottle_ml / pour_ml) : 0

// What one sale takes off. A whole bottle of gin takes all its shots.
export const saleTakes = (soldAs: 'bottle' | 'pour', u: StockUnit) =>
  soldAs === 'bottle' && isPoured(u) ? u.pack_size : 1

// A drink as it is kept the first time it comes in.
export type NewStockItem = StockUnit & {
  name: string
  kind: 'plain' | PouredKind
  sells: 'bottle' | 'pour' | 'both'
  bottle_ml?: number
  pour_ml?: number
}
