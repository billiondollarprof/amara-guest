// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/page.tsx: the Menu screen. A restaurant: its dishes, prices and
 * sections, which its screens show in turn. A hotel: a menu for each
 * department, Kitchen and Bar, which the TVs show and guests order from,
 * and the departments' names and numbers (BOOKINGS-AND-BILLS.md section 9).
 *
 * Never: load dishes here; MenuPanel does, for the venue on screen.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { MenuBody } from './MenuBody'

export default function MenuPage() {
  const { venue } = useVenue()
  const hotel = venue.kind === 'hotel'
  return (
    <>
      <PageHead
        picture="dining"
        eyebrow={venue.name}
        title="Menu"
        line={
          hotel
            ? 'Each department’s dishes and prices, as the TVs show them.'
            : 'Your dishes and prices, in the order your screens show them.'
        }
      />
      <MenuBody key={venue.id} />
    </>
  )
}
