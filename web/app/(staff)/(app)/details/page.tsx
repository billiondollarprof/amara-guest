// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/page.tsx: the Details screen. What guests are told: Wi-Fi,
 * breakfast, checkout time, and the venue's own pictures on the TVs.
 *
 * Admins of a hotel also get the Booking system panel (BUILD B.3): the
 * address and key the hotel's own booking system sends to.
 *
 * Admins also get the way to Removed here (request 29): everything taken
 * off at the venue, ready to put back.
 *
 * Hotels also choose what the Concierge on their TVs offers (BUILD 4.2),
 * and what a booking must pay to keep its room (BOOKINGS-AND-BILLS.md 2).
 *
 * Never: load data here; DetailsPanel saves through the venue on screen.
 */
'use client'

import Link from 'next/link'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { BookingRule } from './BookingRule'
import { BookingSystem } from './BookingSystem'
import { ConciergeItems } from './ConciergeItems'
import { DetailsPanel } from './DetailsPanel'
import { Pictures } from './Pictures'
import styles from '@/lib/ui/panels.module.css'

export default function DetailsPage() {
  const { db, venue, canEdit, replace } = useVenue()
  return (
    <>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="Details"
        line="What every TV and the Concierge tell your guests."
      />
      <DetailsPanel key={venue.id} db={db} venue={venue} canEdit={canEdit} onSaved={replace} />
      {venue.kind === 'hotel' && (
        <ConciergeItems
          key={`concierge-${venue.id}`}
          db={db}
          venue={venue}
          canEdit={canEdit}
          onSaved={replace}
        />
      )}
      {venue.kind === 'hotel' && (
        <BookingRule
          key={`rule-${venue.id}`}
          db={db}
          venue={venue}
          canEdit={canEdit}
          onSaved={replace}
        />
      )}
      <Pictures key={`pictures-${venue.id}`} db={db} venueId={venue.id} canEdit={canEdit} />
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
          <Link className={styles.goTo} href="/removed/">
            Open Removed
          </Link>
        </section>
      )}
    </>
  )
}
