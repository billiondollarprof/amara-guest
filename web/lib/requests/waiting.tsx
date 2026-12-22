// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/requests/waiting.tsx: the requests still waiting, asked for once
 * every 15 seconds for the whole staff frame, and shared by everything
 * that shows them: the bell in the top bar, the red banner on every screen
 * ("You have 3 requests waiting for your action") and its chime, Home's
 * Requests button, and the Requests page as it opens.
 *
 * Why: Anthony, 2026-12-18 (HOME-SCREEN.md): requests must be seen even
 * when nobody looks for them. One ask feeds all four, so they always agree
 * and the database is asked once, not four times.
 *
 * Never: ask while the app is hidden; ask for a restaurant (it has no
 * Concierge requests); decide who may tick a request (the database does).
 */
'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { mayServe, requestOrder } from '@amara/shared'
import { listWaiting, type GuestRequest } from './data'

type Waiting = {
  // Every waiting request, newest first; null until the first answer.
  all: GuestRequest[] | null
  // The ones for this person's job, the oldest first.
  mine: GuestRequest[]
  reload: () => Promise<void>
  // A request ticked done here leaves at once, before the next ask.
  finished: (id: string) => void
}

const NONE: Waiting = { all: null, mine: [], reload: async () => {}, finished: () => {} }
const WaitingContext = createContext<Waiting>(NONE)

export function useWaiting(): Waiting {
  return useContext(WaitingContext)
}

export function WaitingProvider({
  db,
  venueId,
  role,
  desk,
  on,
  children,
}: {
  db: SupabaseClient
  venueId: string
  role: string
  desk: boolean
  on: boolean
  children: React.ReactNode
}) {
  const [all, setAll] = useState<GuestRequest[] | null>(null)

  const reload = useCallback(async () => {
    if (!on || document.visibilityState !== 'visible') return
    const answer = await listWaiting(db, venueId)
    if (answer.problem === null) setAll(answer.data.filter((r) => !r.done_at))
  }, [db, venueId, on])

  useEffect(() => {
    if (!on) return
    void Promise.resolve().then(reload)
    const timer = setInterval(() => void reload(), 15_000)
    const back = () => void reload()
    document.addEventListener('visibilitychange', back)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
    }
  }, [on, reload])

  const value = useMemo((): Waiting => {
    const list = on ? all : []
    const mine = requestOrder(
      (list ?? [])
        .filter((r) => mayServe(role, desk, r.kind))
        .map((r) => ({ ...r, askedAt: r.asked_at, doneAt: r.done_at })),
    )
    return {
      all: list,
      mine,
      reload,
      finished: (id) => setAll((now) => (now ?? []).filter((r) => r.id !== id)),
    }
  }, [on, all, role, desk, reload])

  return <WaitingContext.Provider value={value}>{children}</WaitingContext.Provider>
}
