// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * opinions/page.tsx: Private Opinions, the screen (BUILD 4.1b). What guests
 * dropped from the QR code on their TV or table, behind the menu icon.
 *
 * Why: Anthony, 2026-12-13: "We need private opinions for hotel." The
 * guest says it to the venue, privately; staff read it here and deal with
 * it. Amara's inbox, studied: unhappy ones nobody has handled come first.
 *
 * Never: load data here (OpinionsPanel does); show it to a job that never
 * sees guests (kitchen, bar, storekeeper, housekeeping).
 */
'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { OpinionsPanel } from './OpinionsPanel'

export default function OpinionsPage() {
  const { db, venue, seesGuests, canDesk } = useVenue()
  const router = useRouter()
  useEffect(() => {
    if (!seesGuests) router.replace('/home/')
  }, [seesGuests, router])
  if (!seesGuests) return null
  return (
    <>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="Private Opinions"
        line={
          venue.kind === 'hotel'
            ? 'What your guests told you from the QR code on their TV. Only your team sees them.'
            : 'What your guests told you from the QR code on your screens. Only your team sees them.'
        }
      />
      <OpinionsPanel
        key={venue.id}
        db={db}
        venueId={venue.id}
        venueName={venue.name}
        kind={venue.kind}
        timezone={venue.timezone}
        canMark={canDesk}
      />
    </>
  )
}
