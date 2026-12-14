// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/page.tsx: the Details screen. What guests are told: Wi-Fi,
 * breakfast, checkout time.
 *
 * Admins also get the way to Removed here (request 29): everything taken
 * off at the venue, ready to put back.
 *
 * Never: load data here; DetailsPanel saves through the venue on screen.
 */
'use client'

import Link from 'next/link'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { DetailsPanel } from './DetailsPanel'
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
      {canEdit && (
        <section className={styles.panel} aria-label="Removed">
          <h2 className={styles.panelTitle}>Removed</h2>
          <p className={styles.quiet}>
            Rooms, types, dishes and payments taken off are kept. Put back anything removed by
            mistake.
          </p>
          <Link className={styles.goTo} href="/removed/">
            Open Removed
          </Link>
        </section>
      )}
    </>
  )
}
