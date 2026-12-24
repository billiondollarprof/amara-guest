// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Hero.tsx: the top of Home, joined to the top bar: a slim band with a
 * photograph under its emerald, a greeting by name for the time of day at
 * the venue, today's date, and how full it is.
 *
 * Why: the first thing staff see each shift should feel like the hotel,
 * and say the one number that matters most. The greeting is personal and
 * varies at each sign in, never the same words twice running (Anthony,
 * 2026-12-18, HOME-SCREEN.md; the words are in shared/staff-greeting.ts).
 *
 * Slim and part of the bar (Anthony, 2026-12-21, REVIEW C1: "The big
 * greeting card takes the whole top"), so what matters rises into view.
 *
 * Never: greet by the wrong time of day: the venue's own clock is used,
 * not the device's.
 */
'use client'

import { useState } from 'react'
import { dayPart, firstName, staffGreeting } from '@amara/shared'
import type { Venue } from '@/lib/venues/data'
import styles from './home.module.css'

function hourAt(timezone: string): number {
  return (
    Number(
      new Intl.DateTimeFormat('en-GB', {
        hour: 'numeric',
        hour12: false,
        timeZone: timezone,
      }).format(new Date()),
    ) % 24
  )
}

// The greeting for this sign in. Kept for the tab (sessionStorage), so it
// stays put while staff move around, and changes with the next sign in or
// the next part of the day. The last words shown stay on the device
// (localStorage), so the next greeting is never the same; none kept means
// a first sign in here: "Nice to meet you".
function greetingFor(userId: string, name: string, timezone: string): string {
  const hour = hourAt(timezone)
  const part = dayPart(hour)
  const tabKey = `amara-guest-greeting:${userId}`
  const lastKey = `amara-guest-greeted:${userId}`
  try {
    const kept = JSON.parse(sessionStorage.getItem(tabKey) ?? 'null') as {
      part: string
      words: string
      name: string
    } | null
    if (kept && kept.part === part && kept.name === name) return kept.words
    const last = localStorage.getItem(lastKey)
    // "Good morning" and its kin once in 24 hours, signed in or out (Anthony,
    // 2026-12-21); later unlocks the same day get the other lines.
    const goodKey = `amara-guest-goodat:${userId}`
    const goodAt = Number(localStorage.getItem(goodKey) ?? 0)
    const goodDone = Date.now() - goodAt < 24 * 60 * 60 * 1000
    const words = staffGreeting({
      hour,
      name,
      first: last === null,
      last,
      pick: Math.random(),
      goodDone,
    })
    if (words.startsWith('Good ')) localStorage.setItem(goodKey, String(Date.now()))
    sessionStorage.setItem(tabKey, JSON.stringify({ part, words, name }))
    localStorage.setItem(lastKey, words)
    return words
  } catch {
    return staffGreeting({ hour, name, first: false, last: null, pick: 0 })
  }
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
  userId,
  fullName,
}: {
  venue: Venue
  inUse: number
  total: number
  showUse?: boolean
  userId: string
  fullName: string | null
}) {
  const name = firstName(fullName)
  const [greeting] = useState(() => greetingFor(userId, name, venue.timezone))
  // A hotel: rooms with a guest in. A restaurant: screens paired and on.
  const restaurant = venue.kind === 'restaurant'
  return (
    <header
      className={styles.hero}
      style={
        {
          '--picture': `url('/img/${restaurant ? 'dining' : 'lamp'}.webp')`,
        } as React.CSSProperties
      }
    >
      <p className={styles.heroDate}>{dateLine(venue.timezone)}</p>
      <h1 className={styles.heroTitle}>{greeting}.</h1>
      {showUse && total > 0 && (
        <p className={styles.heroStat}>
          <strong>{inUse}</strong> of {total} {restaurant ? 'screens paired' : 'rooms in use today'}
        </p>
      )}
    </header>
  )
}
