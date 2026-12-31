// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/inventory/count-draft.ts: a count that is not finished, by person, venue
 * and place (lib/drafts/drafts.ts keeps it).
 *
 * Why: Anthony, 2026-12-31: "so nothing is lost".
 *
 * Never: keep an empty count as a draft.
 */
import { clearDraft, readDraft, saveDraft } from '@/lib/drafts/drafts'
import type { Typed } from '@amara/shared'
import type { StockPlace } from './data'

// What was typed for each drink, and what the app said at that moment.
export type CountEntry = Typed & { seen: number }
export type Count = Record<string, CountEntry>
export type CountOwner = { userId: string; venueId: string; place: StockPlace }

const nameOf = (o: CountOwner) => `count:${o.venueId}:${o.place}`
const isBox = (s: unknown) => typeof s === 'string' && /^\d{0,4}$/.test(s)
function isCount(value: unknown): value is Count {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value as Record<string, Partial<CountEntry> | null>).every(
      (e) => !!e && isBox(e.packs) && isBox(e.loose) && Number.isInteger(e.seen),
    )
  )
}

export const readCount = (o: CountOwner) => readDraft(o.userId, nameOf(o), isCount)
export const clearCount = (o: CountOwner) => clearDraft(o.userId, nameOf(o))
// Whether the device kept it.
export function keepCount(o: CountOwner, count: Count): boolean {
  const typed = Object.entries(count).filter(([, e]) => e.packs !== '' || e.loose !== '')
  if (typed.length) return saveDraft(o.userId, nameOf(o), Object.fromEntries(typed))
  clearCount(o)
  return true
}
