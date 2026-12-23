// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * automations/AutomationsBody.tsx: everything on Automations under its heading. Shown on
 * its own page, and as a tab in Admin (Anthony, 2026-12-23: one Admin button
 * holds everything admin does).
 *
 * Never: show a change to somebody who may not make it; the database checks
 * it again.
 */
'use client'

import { useVenue } from '@/lib/venues/context'
import styles from '@/lib/ui/panels.module.css'

export function AutomationsBody() {
  const { venue } = useVenue()
  const hotel = venue.kind === 'hotel'
  return (
    <>
      <section className={styles.panel} aria-label="Automations">
        <h2 className={styles.panelTitle}>Coming soon</h2>
        <p className={styles.lead}>
          {hotel
            ? 'A thank you to each guest after checkout, by name, and other messages you choose.'
            : 'A thank you to each customer after their visit, and other messages you choose. You decide how to collect their numbers.'}
        </p>
        <p className={styles.quiet}>
          An add on, pay as you go: you pay only for the messages sent.
        </p>
      </section>
    </>
  )
}
