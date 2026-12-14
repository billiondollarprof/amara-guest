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
  const { db, venue } = useVenue()
  return (
    <OnlyFor kind="hotel">
      <PageHead
        picture="front-desk"
        eyebrow={venue.name}
        title="Check-Ins"
        line="Tap a free room to welcome a guest. Their TV greets them by name."
      />
      <CheckInsPanel key={venue.id} db={db} venueId={venue.id} kind={venue.kind} />
    </OnlyFor>
  )
}
