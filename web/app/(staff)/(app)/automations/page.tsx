// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * automations/page.tsx: Automations, behind the menu icon. Messages that
 * go out by themselves, as a pay as you go add on. Coming soon for now.
 *
 * Why: request 40 (Anthony, 2026-12-14): check out thank you messages and
 * other messages; Rhema's automations come across later, shaped for
 * hospitality.
 *
 * Never: say a message is sent. Nothing here sends yet.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { AutomationsBody } from './AutomationsBody'

export default function AutomationsPage() {
  const { venue } = useVenue()
  return (
    <>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="Automations"
        line="Messages that go out by themselves, at the right moment."
      />
      <AutomationsBody key={venue.id} />
    </>
  )
}
