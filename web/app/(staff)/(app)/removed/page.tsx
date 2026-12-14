// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * removed/page.tsx: Removed, everything taken off at the venue, with Put
 * back on each: rooms (screens at a restaurant), room types, dishes and
 * payments.
 *
 * Why: Anthony, 2026-12-14 (request 29): "Any data removed should go to
 * remove list, of which they can go and recover it."
 *
 * Never: load data here; RemovedPanel does, for the venue on screen.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { RemovedPanel } from './RemovedPanel'

export default function RemovedPage() {
  const { db, venue, canEdit } = useVenue()
  return (
    <>
      <PageHead
        picture="reception"
        eyebrow={venue.name}
        title="Removed"
        line="Everything taken off in the last 30 days. Put back anything removed by mistake."
      />
      <RemovedPanel key={venue.id} db={db} venue={venue} canEdit={canEdit} />
    </>
  )
}
