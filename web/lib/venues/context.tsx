// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/context.tsx: which venue the signed in person is working in,
 * shared by every staff screen.
 *
 * Why: Home, Check-Ins, Rooms, the Gold List and Details are separate
 * screens with their own addresses, but they all need the same venue. It
 * is loaded once here and kept while staff move between screens, so moving
 * never reloads it. The choice of venue is remembered on the device.
 *
 * Never: decide what anyone may see. The database (RLS) does that; this
 * only says which of their own venues is on screen.
 */
'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { useAuth } from '@/lib/auth/session'
import { accessFromTicks, jobTicks } from '@amara/shared'
import { myVenues, type MyVenue, type Role, type Venue } from './data'
import { acceptInvites, goneFrom } from './team'

const CHOSEN_KEY = 'amara-guest-venue'

type VenueState = {
  db: SupabaseClient
  venues: MyVenue[]
  venue: Venue
  role: Role
  // The signed in person's name here, if the team list has one (Home's
  // greeting, HOME-SCREEN.md).
  myName: string | null
  // A supervisor given admin access (shared/access.ts, mayManage).
  adminAccess: boolean
  // An admin (working another job for now or not), or whoever set the venue up: they deal with managers and
  // admins (private.is_top, 20261215110000_register.sql).
  top: boolean
  // What this person may do here (shared/access.ts).
  canEdit: boolean
  canDesk: boolean
  seesGuests: boolean
  seesAll: boolean
  canPair: boolean
  choose: (venueId: string) => void
  replace: (venue: Venue) => void
  reload: () => Promise<void>
}

const VenueContext = createContext<VenueState | null>(null)

// ===== 1. For screens: the venue on screen ===================================
export function useVenue(): VenueState {
  const state = useContext(VenueContext)
  if (!state) throw new Error('useVenue outside VenueProvider')
  return state
}

// ===== 2. The loader, used once by the staff frame ===========================
export type VenueLoad =
  | { kind: 'loading' }
  | { kind: 'problem'; problem: string; retry: () => void }
  // gone: the venues that took this person off the team, if any.
  | { kind: 'none'; db: SupabaseClient; reload: () => Promise<void>; gone: string[] }
  | { kind: 'ready'; state: VenueState }

export function useVenueLoad(): VenueLoad {
  const { status, client, userId } = useAuth()
  const [venues, setVenues] = useState<MyVenue[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [gone, setGone] = useState<string[]>([])

  const reload = useCallback(async () => {
    if (!client || !userId) return
    // An invite waiting for this email joins them first (BUILD A.2).
    await acceptInvites(client)
    const answer = await myVenues(client, userId)
    if (answer.problem !== null) return setProblem(answer.problem)
    setProblem(null)
    setGone(answer.data.length === 0 ? await goneFrom(client) : [])
    setVenues(answer.data)
  }, [client, userId])

  useEffect(() => {
    if (status !== 'ready') return
    void Promise.resolve().then(() => {
      setChosenId(localStorage.getItem(CHOSEN_KEY))
      return reload()
    })
  }, [status, reload])

  // Nothing on screen yet: keep trying by itself, so nobody has to press.
  const stuck = problem !== null && !venues
  useEffect(() => {
    if (!stuck) return
    const again = () => void reload()
    const timer = setInterval(again, 10_000)
    window.addEventListener('online', again)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', again)
    }
  }, [stuck, reload])

  const choose = useCallback((venueId: string) => {
    localStorage.setItem(CHOSEN_KEY, venueId)
    setChosenId(venueId)
  }, [])

  const replace = useCallback((venue: Venue) => {
    setVenues((now) => (now ?? []).map((v) => (v.venue.id === venue.id ? { ...v, venue } : v)))
  }, [])

  return useMemo((): VenueLoad => {
    // A check that failed never takes a working screen away.
    if (problem && !venues) return { kind: 'problem', problem, retry: () => void reload() }
    if (!client || !venues) return { kind: 'loading' }
    if (venues.length === 0) return { kind: 'none', db: client, reload, gone }
    const mine = venues.find((v) => v.venue.id === chosenId) ?? venues[0]!
    return {
      kind: 'ready',
      state: {
        db: client,
        venues,
        venue: mine.venue,
        role: mine.role,
        myName: mine.full_name?.trim() || null,
        adminAccess: mine.admin_access === true,
        top:
          mine.role === 'admin' ||
          mine.home_role === 'admin' ||
          (!!userId && mine.venue.created_by === userId),
        ...accessFromTicks(mine.role, {
          desk: mine.can_desk ?? jobTicks(mine.role).desk,
          guests: mine.can_guests ?? jobTicks(mine.role).guests,
          all: mine.can_all ?? jobTicks(mine.role).all,
          pair: mine.can_pair ?? jobTicks(mine.role).pair,
          admin: mine.admin_access === true || jobTicks(mine.role).admin,
        }),
        choose,
        replace,
        reload,
      },
    }
  }, [problem, client, userId, venues, gone, chosenId, choose, replace, reload])
}

export function VenueProvider({
  state,
  children,
}: {
  state: VenueState
  children: React.ReactNode
}) {
  return <VenueContext.Provider value={state}>{children}</VenueContext.Provider>
}
