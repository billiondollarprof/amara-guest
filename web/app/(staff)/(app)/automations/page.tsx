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
import styles from '@/lib/ui/panels.module.css'

export default function AutomationsPage() {
  const { venue } = useVenue()
  const hotel = venue.kind === 'hotel'
  return (
    <>
      <PageHead
        picture="lamp"
        eyebrow={venue.name}
        title="Automations"
        line="Messages that go out by themselves, at the right moment."
      />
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
