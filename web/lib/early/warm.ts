// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/early/warm.ts: load what staff need as soon as they are signed in to
 * a venue, so every screen opens with it already there.
 *
 * A hotel: the rooms, everyone checked in now with their payments, the
 * Gold List, the room types and the TVs. A restaurant: the screens, the
 * TVs and the menu. Each list function keeps its own answer (kept.ts).
 *
 * Why: request 30 (Anthony, 2026-12-14).
 *
 * Never: show anything or report a problem. A screen that needs a list
 * still loads it, and says so if it fails; this only gets there first.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { listDishes } from '@/lib/menu/data'
import { goldList, openStays } from '@/lib/stays/data'
import { paymentsFor } from '@/lib/stays/payments'
import { listRooms, type Venue } from '@/lib/venues/data'
import { listRoomTypes } from '@/lib/venues/roomTypes'
import { roomTvs } from '@/lib/venues/tvs'
import { keep } from './kept'

export async function warm(db: SupabaseClient, venue: Venue): Promise<void> {
  const id = venue.id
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
  ])
  if (stays.problem !== null) return
  const paid = await paymentsFor(
    db,
    stays.data.map((s) => s.id),
  )
  if (paid.problem === null) keep('payments', id, paid.data)
}
