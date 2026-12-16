// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * history/page.tsx: History, from the menu: the money taken. Front desk
 * sees their own shift; admin access sees everybody, or one person.
 *
 * Why: Anthony, 2026-12-16 (HOTEL-OPS.md item 2): "what each front desk
 * collected this shift, for the handover." Rhema's app/history, for a hotel.
 *
 * Never: load data here; TakingsPanel does, for the venue on screen.
 */
'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { OnlyFor } from '../_shell/OnlyFor'
import { TakingsPanel } from './TakingsPanel'

export default function HistoryPage() {
  const { db, venue, canDesk, canEdit } = useVenue()
  const router = useRouter()
  // Only those who take payments; anybody else is sent Home.
  useEffect(() => {
    if (!canDesk) router.replace('/home/')
  }, [canDesk, router])
  if (!canDesk) return null
  return (
    <OnlyFor kind="hotel">
      <PageHead
        picture="reception"
        eyebrow={venue.name}
        title="History"
        line={
          canEdit
            ? 'The money taken, by everybody or by one person, for any period.'
            : 'The money you took this shift. Count the cash against it at the handover.'
        }
      />
      <TakingsPanel key={venue.id} db={db} venue={venue} admin={canEdit} />
    </OnlyFor>
  )
}
