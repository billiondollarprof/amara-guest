// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/inventory/data.ts: reading what stock a place holds, asking the
 * store for more, and saving a count or a delivery. Each save waits on this
 * device when there is no network (lib/offline/waiting.ts).
 *
 * Why: one place for every query the Inventory screen makes.
 *
 * Never: send a stock number to be saved as it is. The database works out
 * each new number from the line that changed it.
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import { saveOrWait, waitingNow, type NewSave, type Refusal } from '@/lib/offline/waiting'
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
// Said in the place of "saved" when it waits for the network.
const BY_ITSELF = 'It goes in by itself when the internet is back.'
export const WAITS = {
  count: `Count saved on this device. ${BY_ITSELF}`,
  receive: `Saved on this device. ${BY_ITSELF}`,
  // The store cannot see it yet, so a person has to say it.
  ask: 'Saved on this device. The store will not see it until the internet is back, so please tell them.',
}
type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m === 'just_saved')
    return 'That was saved a moment ago. If it really is a second one, wait 30 seconds.'
  if (m === 'just_received')
    return 'That was added a moment ago. If more really came, wait 30 seconds.'
  if (m === 'just_asked')
    return 'That list was sent a moment ago. If it really is a second one, wait 30 seconds.'
  if (m === 'still_waiting')
    return 'The store still has your last list. It has to answer that one first.'
  if (m === 'already_have') return 'There is already a drink with that name.'
  if (m === 'too_old') return 'This waited for more than 7 days, so it was not saved.'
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
  return { data: withWaiting((data ?? []) as StockItem[], venueId, place), problem: null }
}

// What waits to be sent is on the screen already, so nobody counts, or
// receives, on top of an old number. In the order they were made.
export function withWaiting(list: StockItem[], venueId: string, place: StockPlace): StockItem[] {
  const items = list.map((i) => ({ ...i }))
  for (const task of waitingNow()) {
    if (task.venueId !== venueId || task.refused) continue
    if (task.action === 'count' && task.args.place === place)
      for (const line of task.args.lines as CountLine[]) {
        const item = items.find((i) => i.id === line.item_id)
        if (!item) continue
        Object.assign(item, { here: line.counted, start: line.counted, received: 0, sold: 0 })
        Object.assign(item, { wasted: 0, counted_by: 'you' })
        item.counted_at = new Date(task.at).toISOString()
      }
    if (task.action === 'receive' && place === 'store') {
      const item = items.find((i) => i.id === task.args.item_id)
      if (item) item.here += Number(task.args.amount)
      if (item) item.received += Number(task.args.amount)
    }
  }
  return items
}

// ===== Saving ================================================================
// waits: it is on this device, and goes by itself when the internet is back.
type Saved = Answer<{ waits: boolean }>
async function save(db: SupabaseClient, what: NewSave): Promise<Saved> {
  const outcome = await saveOrWait(db, what)
  if (outcome.kind === 'refused') return { data: null, problem: problem(outcome.error) }
  return { data: { waits: outcome.kind === 'waits' }, problem: null }
}
// Why one that waited was not taken, in the same words the form would use.
export const refusedWords = (refused: Refusal) => problem(refused)
const drinks = (n: number) => `${n} ${n === 1 ? 'drink' : 'drinks'}`

export function askStore(db: SupabaseClient, venueId: string, lines: RestockLine[]) {
  return save(db, {
    venueId,
    action: 'ask',
    args: { place: 'bar', lines },
    label: `List for the store, ${drinks(lines.length)}`,
  })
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
export function receiveStock(db: SupabaseClient, venueId: string, d: Delivery, words: string) {
  return save(db, { venueId, action: 'receive', args: d, label: `Received: ${words}` })
}

// A count. seen is what the app said when the person counted that drink: the
// database refuses the count if it has moved since. typed is kept with it, so
// a refused count opens again as it was.
export type CountLine = { item_id: string; seen: number; counted: number }
export function saveCount(
  db: SupabaseClient,
  venueId: string,
  place: StockPlace,
  lines: CountLine[],
  typed: unknown,
) {
  return save(db, {
    venueId,
    action: 'count',
    args: { place, lines },
    label: `Count of the ${place}, ${drinks(lines.length)}`,
    back: typed,
  })
}
