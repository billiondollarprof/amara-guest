// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * check-ins/page.tsx: the Check-Ins screen. Every room, who is in it, one
 * tap to check a guest in or out.
 *
 * Never: load data here; CheckInsPanel does, for the venue on screen.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { OnlyFor } from '../_shell/OnlyFor'
import { CheckInsPanel } from './CheckInsPanel'

export default function CheckInsPage() {
  const { db, venue, canDesk } = useVenue()
  return (
    <OnlyFor kind="hotel" guests>
      <PageHead
        picture="front-desk"
        eyebrow={venue.name}
        title="Check-Ins"
        line={
          canDesk
            ? 'Tap a free room to welcome a guest. Their TV greets them by name.'
            : 'Every room, and who is in it now.'
        }
      />
      <CheckInsPanel key={venue.id} db={db} venue={venue} canDesk={canDesk} />
    </OnlyFor>
  )
}
