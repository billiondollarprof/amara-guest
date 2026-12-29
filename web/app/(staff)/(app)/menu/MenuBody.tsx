// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/MenuBody.tsx: everything on Menu under its heading. Shown on
 * its own page, and as a tab in Admin (Anthony, 2026-12-23: one Admin button
 * holds everything admin does).
 *
 * Never: show a change to somebody who may not make it; the database checks
 * it again.
 */
'use client'

import { useEffect, useState } from 'react'
import { useVenue } from '@/lib/venues/context'
import { listDepartments, type Department } from '@/lib/menu/departments'
import { Departments } from './Departments'
import { MenuPanel } from './MenuPanel'
import panels from '@/lib/ui/panels.module.css'

export function MenuBody() {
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
      {/* Only for whoever may change them (Anthony, 2026-12-29). */}
      {hotel && departments && canEdit && (
        <Departments
          key={`dep-${venue.id}`}
          db={db}
          venueId={venue.id}
          departments={departments}
          onSaved={(next) =>
            setDepartments((now) => (now ?? []).map((d) => (d.job === next.job ? next : d)))
          }
        />
      )}
    </>
  )
}
