// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/OnlyFor.tsx: wraps a screen that only one kind of venue has.
 * Anybody else who reaches it (an old bookmark, a typed address, a
 * switch of venue) is sent Home.
 *
 * Why: a restaurant has no Check-Ins or Gold List, a hotel has no Menu.
 * The rail hides them; this stops the address reaching them too. With
 * guests, the screen is also only for jobs that see guests (BUILD A.1):
 * kitchen, bar, storekeeper and housekeeping are sent Home.
 *
 * Never: be the only guard on data. RLS decides what is read; this only
 * decides what is drawn.
 */
'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useVenue } from '@/lib/venues/context'
import type { VenueKind } from '@/lib/venues/data'

export function OnlyFor({
  kind,
  guests = false,
  children,
}: {
  kind: VenueKind
  guests?: boolean
  children: React.ReactNode
}) {
  const { venue, seesGuests } = useVenue()
  const router = useRouter()
  const wrong = venue.kind !== kind || (guests && !seesGuests)
  useEffect(() => {
    if (wrong) router.replace('/home/')
  }, [wrong, router])
  return wrong ? null : <>{children}</>
}
