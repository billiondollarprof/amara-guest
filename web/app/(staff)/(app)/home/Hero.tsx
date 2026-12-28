// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Hero.tsx: the top of Home, joined to the top bar: a slim band with a
 * photograph under its emerald, a greeting by name for the time of day at
 * the venue, today's date, and how full it is.
 *
 * Why: the first thing staff see each shift should feel like the hotel,
 * and say the one number that matters most. The greeting is personal and
 * changes whenever they come back, never the same words twice running
 * (Anthony, 2026-12-18 and 12-24; lib/home/greeting.ts chooses it, the words
 * are in shared/staff-greeting.ts).
 *
 * Slim and part of the bar (Anthony, 2026-12-21, REVIEW C1: "The big
 * greeting card takes the whole top"), so what matters rises into view.
 *
 * Never: greet by the wrong time of day: the venue's own clock is used,
 * not the device's.
 */
'use client'

import { useEffect, useState } from 'react'
import { firstName } from '@amara/shared'
import { useAuth } from '@/lib/auth/session'
import { greetingFor } from '@/lib/home/greeting'
import type { Venue } from '@/lib/venues/data'
import styles from './home.module.css'
import own from './hero.module.css'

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
  waiting = null,
  userId,
  fullName,
}: {
  venue: Venue
  inUse: number
  total: number
  showUse?: boolean
  // How many requests wait, for a job that does them and sees no guests.
  waiting?: number | null
  userId: string
  fullName: string | null
}) {
  const name = firstName(fullName)
  const { newAccount, welcomed } = useAuth()
  const [greeting] = useState(() =>
    greetingFor({ userId, name, timeZone: venue.timezone, newAccount }),
  )
  // Nice to meet you is said once ever: the account remembers it.
  useEffect(() => {
    if (newAccount) welcomed()
  }, [newAccount, welcomed])
  // A hotel: rooms with a guest in. A restaurant: screens paired and on.
  const restaurant = venue.kind === 'restaurant'
  return (
    <header
      className={own.hero}
      style={
        {
          '--picture': `url('/img/${restaurant ? 'dining' : 'lamp'}.webp')`,
        } as React.CSSProperties
      }
    >
      <span className={own.lights} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className={own.edge} aria-hidden="true">
        <i />
      </span>
      <p className={styles.heroDate}>{dateLine(venue.timezone)}</p>
      <h1 className={styles.heroTitle}>{greeting.title}.</h1>
      <p className={styles.heroLine}>{greeting.line}</p>
      {showUse && total > 0 && (
        <p className={styles.heroStat}>
          <strong>{inUse}</strong> of {total} {restaurant ? 'screens paired' : 'rooms in use today'}
        </p>
      )}
      {waiting !== null && (
        <p className={styles.heroStat}>
          {waiting === 0 ? (
            'No requests waiting'
          ) : (
            <>
              <strong>{waiting}</strong> {waiting === 1 ? 'request' : 'requests'} waiting
            </>
          )}
        </p>
      )}
    </header>
  )
}
