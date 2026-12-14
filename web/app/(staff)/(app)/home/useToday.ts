// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/useToday.ts: everything Home shows, loaded at once: the rooms, who
 * is in them, the Gold List and which rooms have a TV. For a restaurant:
 * its screens, which are paired, and the dishes on its menu. Refreshed every 30
 * seconds while Home is open, and when the tab comes back into view.
 *
 * Why: four small reads in parallel are faster than one screen waiting on
 * another, and the numbers on Home must not go stale at a busy desk.
 *
 * Never: write anything. Home only reads.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { listDishes, type Dish } from '@/lib/menu/data'
import { goldList, openStays, type GoldGuest, type OpenStay } from '@/lib/stays/data'
import { listRooms, type Room } from '@/lib/venues/data'
import { roomTvs, type RoomTv } from '@/lib/venues/tvs'
import { keptNow } from '@/lib/early/kept'

export type Today = {
  rooms: Room[]
  stays: OpenStay[]
  gold: GoldGuest[]
  tvs: RoomTv[]
  // A restaurant's dishes on the menu now (none for a hotel).
  dishes: Dish[]
}

// What was loaded already (at sign in, or by another screen), if all of it is.
function keptToday(venueId: string, restaurant: boolean): Today | null {
  const rooms = keptNow<Room[]>('rooms', venueId)
  const tvs = keptNow<RoomTv[]>('tvs', venueId)
  const stays = restaurant ? [] : keptNow<OpenStay[]>('stays', venueId)
  const gold = restaurant ? [] : keptNow<GoldGuest[]>('gold', venueId)
  const dishes = restaurant ? keptNow<Dish[]>('dishes', venueId) : []
  if (!rooms || !tvs || !stays || !gold || !dishes) return null
  return {
    rooms: rooms.filter((room) => !room.archived_at),
    stays,
    gold,
    tvs,
    dishes: dishes.filter((dish) => !dish.archived_at),
  }
}

export function useToday(db: SupabaseClient, venueId: string, restaurant = false) {
  const [today, setToday] = useState<Today | null>(() => keptToday(venueId, restaurant))
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    const none = { data: [] as never[], problem: null }
    // A restaurant has no stays or Gold List; a hotel has no menu.
    const [r, s, g, t, d] = await Promise.all([
      listRooms(db, venueId),
      restaurant ? none : openStays(db, venueId),
      restaurant ? none : goldList(db, venueId),
      roomTvs(db, venueId),
      restaurant ? listDishes(db, venueId) : none,
    ])
    const first = [r, s, g, t, d].find((a) => a.problem !== null)
    if (first?.problem) return setProblem(first.problem)
    setProblem(null)
    setToday({
      rooms: (r.data ?? []).filter((room) => !room.archived_at),
      stays: s.data ?? [],
      gold: g.data ?? [],
      tvs: t.data ?? [],
      dishes: (d.data ?? []).filter((dish) => !dish.archived_at),
    })
  }, [db, venueId, restaurant])

  useEffect(() => {
    void Promise.resolve().then(load)
    const timer = setInterval(() => void load(), 30_000)
    const back = () => document.visibilityState === 'visible' && void load()
    document.addEventListener('visibilitychange', back)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
    }
  }, [load])

  return { today, problem, reload: load }
}
