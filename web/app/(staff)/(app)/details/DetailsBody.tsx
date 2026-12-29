// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/DetailsBody.tsx: everything on Details under its heading. Shown on
 * its own page, and as a tab in Admin (Anthony, 2026-12-23: one Admin button
 * holds everything admin does).
 *
 * Never: show a change to somebody who may not make it; the database checks
 * it again.
 */
'use client'

import Link from 'next/link'
import { useVenue } from '@/lib/venues/context'
import { BookingRule } from './BookingRule'
import { BookingSystem } from './BookingSystem'
import { ConciergeItems } from './ConciergeItems'
import { DetailsPanel } from './DetailsPanel'
import { Pictures } from './Pictures'
import styles from '@/lib/ui/panels.module.css'

export function DetailsBody() {
  const { db, venue, canEdit, replace } = useVenue()
  return (
    <>
      <DetailsPanel key={venue.id} db={db} venue={venue} canEdit={canEdit} onSaved={replace} />
      {/* What only admin access may change is not shown to anybody else
          (Anthony, 2026-12-29). They read the details above. */}
      {canEdit && venue.kind === 'hotel' && (
        <ConciergeItems
          key={`concierge-${venue.id}`}
          db={db}
          venue={venue}
          canEdit={canEdit}
          onSaved={replace}
        />
      )}
      {canEdit && venue.kind === 'hotel' && (
        <BookingRule
          key={`rule-${venue.id}`}
          db={db}
          venue={venue}
          canEdit={canEdit}
          onSaved={replace}
        />
      )}
      {canEdit && (
        <Pictures key={`pictures-${venue.id}`} db={db} venueId={venue.id} canEdit={canEdit} />
      )}
      {canEdit && venue.kind === 'hotel' && (
        <BookingSystem key={`hooks-${venue.id}`} db={db} venueId={venue.id} />
      )}
      {canEdit && (
        <section className={styles.panel} aria-label="Removed">
          <h2 className={styles.panelTitle}>Removed</h2>
          <p className={styles.quiet}>
            Rooms, types, dishes, payments and pictures taken off are kept. Put back anything
            removed by mistake.
          </p>
          <Link className={styles.goTo} href="/admin/?tab=removed">
            Open Removed
          </Link>
        </section>
      )}
    </>
  )
}
