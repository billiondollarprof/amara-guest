// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/page.tsx: Team, behind the menu icon. Who works at the venue, their
 * jobs, invites, and who was taken off (BUILD A.2, A.3).
 *
 * Why: Anthony, 2026-12-15: "Team, behind the menu icon: who works here,
 * their job, invite, change a job, give a supervisor admin access, take
 * someone off (kept on record)."
 *
 * Never: show it to a job that does not see everything; they are sent
 * Home (the database refuses the list anyway).
 */
'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { TeamPanel } from './TeamPanel'

export default function TeamPage() {
  const { db, venue, role, adminAccess, canEdit, seesAll } = useVenue()
  const router = useRouter()
  useEffect(() => {
    if (!seesAll) router.replace('/home/')
  }, [seesAll, router])
  if (!seesAll) return null
  return (
    <>
      <PageHead
        picture="reception"
        eyebrow={venue.name}
        title="Team"
        line="Everyone who works here, and what each of them can do."
      />
      <TeamPanel
        key={venue.id}
        db={db}
        venue={venue}
        myJob={role}
        adminAccess={adminAccess}
        canEdit={canEdit}
      />
    </>
  )
}
