// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/inventory/data.ts: reading what stock a place holds, and asking the
 * store for more.
 *
 * Why: one place for every query the Inventory screen makes.
 *
 * Never: send a stock number to be saved as it is. The database works out
 * each new number from the line that changed it.
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { StockDay, StockUnit } from '@amara/shared'

export type StockItem = StockUnit &
  StockDay & {
    id: string
    name: string
    section: string
    here: number
    usual: number
    // Who counted it last, and when.
    counted_by: string | null
    counted_at: string | null
  }
export type RestockLine = { item_id: string; amount: number }
type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m === 'just_asked')
    return 'That list was sent a moment ago. If it really is a second one, wait 30 seconds.'
  if (error.code === '42501') return 'This is for another job.'
  if (noConnection(m)) return NO_CONNECTION
  return 'That did not work. Please try again.'
}

export async function listStock(db: SupabaseClient, venueId: string): Promise<Answer<StockItem[]>> {
  const { data, error } = await db.rpc('inventory_list', { p_venue_id: venueId, p_place: 'bar' })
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
