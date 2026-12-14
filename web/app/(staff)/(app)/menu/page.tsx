// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/page.tsx: the Menu screen, for restaurants. The dishes, their
 * prices and sections, which the restaurant's screens show in turn.
 *
 * Never: load data here; MenuPanel does, for the venue on screen. A hotel
 * has no Menu: it is sent Home.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { OnlyFor } from '../_shell/OnlyFor'
import { MenuPanel } from './MenuPanel'

export default function MenuPage() {
  const { db, venue, canEdit } = useVenue()
  return (
    <OnlyFor kind="restaurant">
      <PageHead
        picture="dining"
        eyebrow={venue.name}
        title="Menu"
        line="Your dishes and prices, in the order your screens show them."
      />
      <MenuPanel
        key={venue.id}
        db={db}
        venueId={venue.id}
        currency={venue.currency}
        canEdit={canEdit}
      />
    </OnlyFor>
  )
}
