// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/page.tsx: In house, every guest checked in now. Search them,
 * tap one to see their stay, change the checkout, and take payments.
 *
 * Why: Anthony, 2026-12-14 (request 31). Home shows a few; "See all" comes
 * here.
 *
 * Never: load data here; InHousePanel does, for the venue on screen.
 */
'use client'

import { OnlyFor } from '../_shell/OnlyFor'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { InHousePanel } from './InHousePanel'

export default function InHousePage() {
  const { db, venue, canEdit, canDesk } = useVenue()
  return (
    <OnlyFor kind="hotel" guests>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="In house"
        line={
          canDesk
            ? 'Every guest staying now. Tap one for their stay and payments.'
            : 'Every guest staying now. Tap one to see their stay and payments.'
        }
      />
      <InHousePanel key={venue.id} db={db} venue={venue} canEdit={canEdit} canDesk={canDesk} />
    </OnlyFor>
  )
}
