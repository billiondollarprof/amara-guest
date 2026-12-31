// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/inventory/data.ts: reading what stock a place holds, asking the
 * store for more, and saving a count.
 *
 * Why: one place for every query the Inventory screen makes.
 *
 * Never: send a stock number to be saved as it is. The database works out
 * each new number from the line that changed it.
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { NewStockItem, StockDay, StockUnit } from '@amara/shared'

export type StockItem = StockUnit &
  StockDay & {
    id: string
    name: string
    section: string
    here: number
    usual: number
    kind?: NewStockItem['kind']
    pour_ml?: number | null
    // Who counted it last, and the moment they did.
    counted_by: string | null
    counted_at: string | null
  }
export type StockPlace = 'bar' | 'store'
export type RestockLine = { item_id: string; amount: number }
export const MOVED = 'Something was sold or came in while you were counting.'
type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m === 'just_received')
    return 'That was added a moment ago. If more really came, wait 30 seconds.'
  if (m === 'just_asked')
    return 'That list was sent a moment ago. If it really is a second one, wait 30 seconds.'
  if (m === 'moved') return MOVED
  if (error.code === '42501') return 'This is for another job.'
  if (noConnection(m)) return NO_CONNECTION
  return 'That did not work. Please try again.'
}

export async function listStock(
  db: SupabaseClient,
  venueId: string,
  place: StockPlace,
): Promise<Answer<StockItem[]>> {
  const { data, error } = await db.rpc('inventory_list', { p_venue_id: venueId, p_place: place })
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as StockItem[], problem: null }
}

export async function askStore(
  db: SupabaseClient,
  venueId: string,
  lines: RestockLine[],
): Promise<Answer<true>> {
  const { error } = await db.rpc('inventory_ask', {
    p_venue_id: venueId,
    p_place: 'bar',
    p_lines: lines,
  })
  return error ? { data: null, problem: problem(error) } : { data: true, problem: null }
}

// What came into the store. A new drink goes in with its first delivery, in
// one save, so there is never a drink without stock or stock without a drink.
export type Delivery = {
  item_id: string | null
  fresh: NewStockItem | null
  amount: number
  case_word: 'crate' | 'carton' | null
  case_size: number | null
}
export async function receiveStock(
  db: SupabaseClient,
  venueId: string,
  d: Delivery,
): Promise<Answer<true>> {
  const { error } = await db.rpc('inventory_receive', {
    p_venue_id: venueId,
    p_item_id: d.item_id,
    p_new: d.fresh,
    p_amount: d.amount,
    p_case_word: d.case_word,
    p_case_size: d.case_size,
  })
  return error ? { data: null, problem: problem(error) } : { data: true, problem: null }
}

// A count. seen is what the app said when the person counted that drink: the
// database refuses the count if it has moved since.
export type CountLine = { item_id: string; seen: number; counted: number }
export async function saveCount(
  db: SupabaseClient,
  venueId: string,
  place: StockPlace,
  lines: CountLine[],
): Promise<Answer<true>> {
  const { error } = await db.rpc('inventory_count', {
    p_venue_id: venueId,
    p_place: place,
    p_lines: lines,
  })
  return error ? { data: null, problem: problem(error) } : { data: true, problem: null }
}
