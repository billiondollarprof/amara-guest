// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * rooms/page.tsx: the Rooms screen (Screens at a restaurant). Add rooms,
 * set room types and their prices, change rooms. A hotel's TVs are in tvs/.
 *
 * Never: load data here; RoomsPanel does, for the venue on screen.
 */
'use client'

import { placeWord } from '@amara/shared'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { RoomsPanel } from './RoomsPanel'

export default function RoomsPage() {
  const { db, venue, canEdit, canPair } = useVenue()
  const word = placeWord(venue.kind)
  return (
    <>
      <PageHead
        picture={venue.kind === 'restaurant' ? 'dining' : 'reception'}
        eyebrow={venue.name}
        title={word.charAt(0).toUpperCase() + word.slice(1)}
        line={
          venue.kind === 'restaurant'
            ? 'Every screen in the restaurant, area by area. Tap one to pair it.'
            : 'Every room with its type and price, floor by floor.'
        }
      />
      <RoomsPanel
        key={venue.id}
        db={db}
        venueId={venue.id}
        kind={venue.kind}
        currency={venue.currency}
        canEdit={canEdit}
        canPair={canPair}
      />
    </>
  )
}
