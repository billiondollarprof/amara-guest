// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/page.tsx: the TVs screen: pair a TV, and see every room with its TV
 * or none.
 *
 * Why: Anthony, 2026-12-23: "What is even the difference between pairing a
 * TV and rooms?" Pairing was hidden inside each room's window. Rooms now
 * keeps rooms, types and prices, and everything about TVs is here.
 *
 * Never: load data here; TvsBody does, for the venue on screen.
 */
'use client'

import { Suspense } from 'react'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { TvsBody } from './TvsBody'

export default function TvsPage() {
  const { venue } = useVenue()
  return (
    <>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="TVs"
        line="Pair a TV, and see which ones are on."
      />
      {/* The code in the address is read in the browser, so it waits for it. */}
      <Suspense fallback={null}>
        <TvsBody key={venue.id} />
      </Suspense>
    </>
  )
}
