// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/page.tsx: the Details screen. What guests are told: Wi-Fi,
 * breakfast, checkout time.
 *
 * Never: load data here; DetailsPanel saves through the venue on screen.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { DetailsPanel } from './DetailsPanel'

export default function DetailsPage() {
  const { db, venue, canEdit, replace } = useVenue()
  return (
    <>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="Details"
        line="What every TV and the Concierge tell your guests."
      />
      <DetailsPanel key={venue.id} db={db} venue={venue} canEdit={canEdit} onSaved={replace} />
    </>
  )
}
