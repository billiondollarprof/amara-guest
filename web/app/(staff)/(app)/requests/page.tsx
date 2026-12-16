// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * requests/page.tsx: Requests, the screen (BUILD 4.2). What guests asked
 * for from the Concierge on their room's TV, behind the menu icon.
 *
 * Why: PLAN.md section 7. Every job at a hotel sees it: housekeeping
 * brings the towels, the kitchen the room service, the front desk calls
 * the taxi. A restaurant has no Concierge.
 *
 * Never: load data here (RequestsPanel does).
 */
'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { RequestsPanel } from './RequestsPanel'

export default function RequestsPage() {
  const { db, venue, role, canDesk } = useVenue()
  const router = useRouter()
  const hotel = venue.kind === 'hotel'
  useEffect(() => {
    if (!hotel) router.replace('/home/')
  }, [hotel, router])
  if (!hotel) return null
  return (
    <>
      <PageHead
        picture="reception"
        eyebrow={venue.name}
        title="Requests"
        line="What guests asked for from the Concierge on their TV. Mark each one done when it is."
      />
      <RequestsPanel
        key={venue.id}
        db={db}
        venueId={venue.id}
        timezone={venue.timezone}
        currency={venue.currency}
        role={role}
        desk={canDesk}
      />
    </>
  )
}
