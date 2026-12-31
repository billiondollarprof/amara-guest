// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/early/warm.ts: load what staff need as soon as they are signed in to
 * a venue, so every screen opens with it already there.
 *
 * A hotel: the rooms, everyone checked in now with their payments and bills,
 * the Gold List, the room types, the TVs, the menu and the requests. A restaurant: the screens, the
 * TVs and the menu. Each list function keeps its own answer (kept.ts).
 *
 * Why: request 30 (Anthony, 2026-12-14). And each list read here is also on the
 * device, scrambled, for when the network goes (lib/offline/copies.ts).
 *
 * Never: show anything or report a problem. A screen that needs a list
 * still loads it, and says so if it fails; this only gets there first.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { listDishes } from '@/lib/menu/data'
import { listStock } from '@/lib/inventory/data'
import { listRequests } from '@/lib/requests/data'
import { chargesFor } from '@/lib/stays/charges'
import { goldList, openStays } from '@/lib/stays/data'
import { paymentsFor } from '@/lib/stays/payments'
import { listRooms, type Venue } from '@/lib/venues/data'
import { listRoomTypes } from '@/lib/venues/roomTypes'
import { roomTvs } from '@/lib/venues/tvs'
import { keep } from './kept'

export async function warm(db: SupabaseClient, venue: Venue, role: string): Promise<void> {
  const id = venue.id
  // The bar and the store: their stock.
  if (role === 'bar' || role === 'storekeeper')
    void listStock(db, id, role === 'bar' ? 'bar' : 'store')
  if (venue.kind !== 'hotel') {
    await Promise.all([listRooms(db, id), roomTvs(db, id), listDishes(db, id)])
    return
  }
  const [stays] = await Promise.all([
    openStays(db, id),
    listRooms(db, id),
    goldList(db, id),
    listRoomTypes(db, id),
    roomTvs(db, id),
    listDishes(db, id),
    listRequests(db, id),
  ])
  if (stays.problem !== null) return
  const here = stays.data.map((s) => s.id)
  const [paid, charged] = await Promise.all([paymentsFor(db, here), chargesFor(db, here)])
  if (paid.problem === null) keep('payments', id, paid.data)
  if (charged.problem === null) keep('charges', id, charged.data)
}
