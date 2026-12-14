// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * services/page.tsx: Services, behind the menu icon. What StellaXafe can
 * build for the venue, and a way to ask.
 *
 * Why: request 39 (Anthony, 2026-12-14).
 *
 * Never: load data here; ServicesPanel sends the request.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { ServicesPanel } from './ServicesPanel'

export default function ServicesPage() {
  const { db, venue, canEdit } = useVenue()
  return (
    <>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="Services"
        line="We build your website and booking, made to work with Amara Guest."
      />
      <ServicesPanel key={venue.id} db={db} venue={venue} canEdit={canEdit} />
    </>
  )
}
