// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/page.tsx: Team for somebody who sees everything but has no admin
 * access (a supervisor): who works here, what was done, and nothing to change. Somebody
 * with admin access has it in Admin, so this address takes them there.
 *
 * Never: show it to a job that does not see everything; they are sent
 * Home (the database refuses the list anyway).
 */
'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { ActivityPanel } from './ActivityPanel'
import { TeamPanel } from './TeamPanel'

export default function TeamPage() {
  const { db, venue, canEdit, seesAll } = useVenue()
  const router = useRouter()
  useEffect(() => {
    if (canEdit)
      router.replace(location.hash === '#invite' ? '/admin/?tab=invite' : '/admin/?tab=staff')
    else if (!seesAll) router.replace('/home/')
  }, [canEdit, seesAll, router])
  if (canEdit || !seesAll) return null
  return (
    <>
      <PageHead
        picture="reception"
        eyebrow={venue.name}
        title="Team"
        line="Everyone who works here, and what each of them can do."
      />
      <TeamPanel key={venue.id} db={db} venue={venue} tab="staff" />
      <ActivityPanel key={`log-${venue.id}`} db={db} venue={venue} />
    </>
  )
}
