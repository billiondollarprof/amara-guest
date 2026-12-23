// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/page.tsx: the Details screen. What guests are told: Wi-Fi,
 * breakfast, checkout time, and the venue's own pictures on the TVs.
 *
 * Admins of a hotel also get the Booking system panel (BUILD B.3): the
 * address and key the hotel's own booking system sends to.
 *
 * Admins also get the way to Removed here (request 29): everything taken
 * off at the venue, ready to put back.
 *
 * Hotels also choose what the Concierge on their TVs offers (BUILD 4.2),
 * and what a booking must pay to keep its room (BOOKINGS-AND-BILLS.md 2).
 *
 * Never: load data here; DetailsPanel saves through the venue on screen.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { DetailsBody } from './DetailsBody'

export default function DetailsPage() {
  const { venue } = useVenue()
  return (
    <>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="Details"
        line="What every TV and the Concierge tell your guests."
      />
      <DetailsBody key={venue.id} />
    </>
  )
}
