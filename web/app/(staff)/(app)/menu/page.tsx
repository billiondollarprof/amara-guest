// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/page.tsx: the Menu screen. A restaurant: its dishes, prices and
 * sections, which its screens show in turn. A hotel: a menu for each
 * department, Kitchen and Bar, which the TVs show and guests order from,
 * and the departments' names and numbers (BOOKINGS-AND-BILLS.md section 9).
 *
 * Never: load dishes here; MenuPanel does, for the venue on screen.
 */
'use client'

import { useEffect, useState } from 'react'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { listDepartments, type Department } from '@/lib/menu/departments'
import { Departments } from './Departments'
import { MenuPanel } from './MenuPanel'
import panels from '@/lib/ui/panels.module.css'

export default function MenuPage() {
  const { db, venue, canEdit } = useVenue()
  const hotel = venue.kind === 'hotel'
  const [departments, setDepartments] = useState<Department[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (!hotel) return
    void listDepartments(db, venue.id).then((answer) => {
      if (answer.problem !== null) setProblem(answer.problem)
      else setDepartments(answer.data)
    })
  }, [db, venue.id, hotel])

  return (
    <>
      <PageHead
        picture="dining"
        eyebrow={venue.name}
        title="Menu"
        line={
          hotel
            ? 'Each department’s dishes and prices, as the TVs show them.'
            : 'Your dishes and prices, in the order your screens show them.'
        }
      />
      {hotel && problem && (
        <p className={panels.problem} role="alert">
          {problem}
        </p>
      )}
      {hotel && !departments && !problem && <p className={panels.quiet}>Loading the menu…</p>}
      {(!hotel || departments) && (
        <MenuPanel
          key={venue.id}
          db={db}
          venueId={venue.id}
          currency={venue.currency}
          canEdit={canEdit}
          departments={departments ?? undefined}
        />
      )}
      {hotel && departments && (
        <Departments
          key={`dep-${venue.id}`}
          db={db}
          venueId={venue.id}
          departments={departments}
          canEdit={canEdit}
          onSaved={(next) =>
            setDepartments((now) => (now ?? []).map((d) => (d.job === next.job ? next : d)))
          }
        />
      )}
    </>
  )
}
