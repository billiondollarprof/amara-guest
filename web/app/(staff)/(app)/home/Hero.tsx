// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Hero.tsx: the top of Home. A photograph of the venue's kind of
 * place, the greeting for the time of day at the venue, today's date, and
 * one line on how full it is.
 *
 * Why: the first thing staff see each shift should feel like the hotel,
 * and say the one number that matters most.
 *
 * Never: greet by the wrong time of day: the venue's own clock is used,
 * not the device's.
 */
import type { Venue } from '@/lib/venues/data'
import { PageHead } from '@/lib/ui/PageHead'
import styles from './home.module.css'

function partOfDay(timezone: string): string {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: timezone }).format(
      new Date(),
    ),
  )
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

function dateLine(timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: timezone,
  }).format(new Date())
}

// showUse: false for a job that never sees guests, which cannot know how
// many rooms are in use (BUILD A.1).
export function Hero({
  venue,
  inUse,
  total,
  showUse = true,
}: {
  venue: Venue
  inUse: number
  total: number
  showUse?: boolean
}) {
  // A hotel: rooms with a guest in. A restaurant: screens paired and on.
  const restaurant = venue.kind === 'restaurant'
  return (
    <PageHead
      picture={venue.kind === 'restaurant' ? 'dining' : 'lamp'}
      eyebrow={dateLine(venue.timezone)}
      title={`${partOfDay(venue.timezone)}.`}
      line={`Welcome to ${venue.name}.`}
    >
      {showUse && total > 0 && (
        <p className={styles.heroStat}>
          <strong>{inUse}</strong> of {total} {restaurant ? 'screens paired' : 'rooms in use today'}
          <span className={styles.heroBar} aria-hidden="true">
            <span style={{ width: `${Math.round((inUse / total) * 100)}%` }} />
          </span>
        </p>
      )}
    </PageHead>
  )
}
