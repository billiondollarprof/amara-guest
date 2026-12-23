// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/page.tsx: In house, every guest checked in now. Search them,
 * tap one to see their stay, change the checkout, and take payments.
 *
 * Why: Anthony, 2026-12-14 (request 31). Home shows a few; "See all" comes
 * here.
 *
 * The kitchen and the bar get their own In house (DepartmentPanel.tsx): the
 * guests to order for, and only their own sales (REVIEW B6, B9).
 *
 * Never: load data here; InHousePanel does, for the venue on screen.
 */
'use client'

import { OnlyFor } from '../_shell/OnlyFor'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { DepartmentPanel } from './DepartmentPanel'
import { InHousePanel } from './InHousePanel'

export default function InHousePage() {
  const { db, venue, canEdit, canDesk, seesGuests, role } = useVenue()
  if ((!seesGuests || canEdit) && (role === 'kitchen' || role === 'bar'))
    return (
      <OnlyFor kind="hotel">
        <PageHead
          picture="lamp"
          eyebrow={venue.name}
          title="In house"
          line="Every guest staying now. Tap one to take their order."
        />
        <DepartmentPanel key={venue.id} db={db} venue={venue} job={role} />
      </OnlyFor>
    )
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
