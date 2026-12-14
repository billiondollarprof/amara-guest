// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/useToday.ts: everything Home shows, loaded at once: the rooms, who
 * is in them, the Gold List and which rooms have a TV. Refreshed every 30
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
import { goldList, openStays, type GoldGuest, type OpenStay } from '@/lib/stays/data'
import { listRooms, type Room } from '@/lib/venues/data'
import { roomTvs, type RoomTv } from '@/lib/venues/tvs'

export type Today = { rooms: Room[]; stays: OpenStay[]; gold: GoldGuest[]; tvs: RoomTv[] }

export function useToday(db: SupabaseClient, venueId: string) {
  const [today, setToday] = useState<Today | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [r, s, g, t] = await Promise.all([
      listRooms(db, venueId),
      openStays(db, venueId),
      goldList(db, venueId),
      roomTvs(db, venueId),
    ])
    const first = [r, s, g, t].find((a) => a.problem !== null)
    if (first?.problem) return setProblem(first.problem)
    setProblem(null)
    setToday({
      rooms: (r.data ?? []).filter((room) => !room.archived_at),
      stays: s.data ?? [],
      gold: g.data ?? [],
      tvs: t.data ?? [],
    })
  }, [db, venueId])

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
