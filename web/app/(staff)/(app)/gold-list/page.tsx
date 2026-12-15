// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * gold-list/page.tsx: the Gold List screen. Guests on their third visit
 * and after.
 *
 * Never: load data here; GoldPanel does, for the venue on screen.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { OnlyFor } from '../_shell/OnlyFor'
import { GoldPanel } from './GoldPanel'

export default function GoldListPage() {
  const { db, venue } = useVenue()
  return (
    <OnlyFor kind="hotel" guests>
      <PageHead
        picture="arrival"
        eyebrow={venue.name}
        title="Gold List"
        line="Your returning guests. They join on their third visit, and their TV thanks them for coming back."
      />
      <GoldPanel key={venue.id} db={db} venueId={venue.id} timezone={venue.timezone} />
    </OnlyFor>
  )
}
