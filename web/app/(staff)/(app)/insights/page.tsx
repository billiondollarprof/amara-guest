// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * insights/page.tsx: Insights, how the hotel is doing over time. Today it
 * holds the Arrivals chart and its note (TrendCard.tsx).
 *
 * Why: Anthony, 2026-12-23 (REVIEW 6.1): Home keeps the greeting, the 4
 * buttons, the numbers and In house now; the chart has a place of its own.
 *
 * Never: load data here; TrendCard does. A job that does not see guests is
 * sent Home, and the database refuses it the counts as well.
 */
'use client'

import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { OnlyFor } from '../_shell/OnlyFor'
import { TrendCard } from './TrendCard'

export default function InsightsPage() {
  const { db, venue } = useVenue()
  return (
    <OnlyFor kind="hotel" guests>
      <PageHead
        picture="arrival"
        eyebrow={venue.name}
        title="Insights"
        line="How the hotel is doing, by the week, the month or the year."
      />
      <TrendCard key={venue.id} db={db} venueId={venue.id} timezone={venue.timezone} />
    </OnlyFor>
  )
}
