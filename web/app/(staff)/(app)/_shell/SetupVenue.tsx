// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * SetupVenue.tsx: the first screen for a new owner. Name the hotel or
 * restaurant, say which it is, pick its time zone. One tap each where it
 * can be (Rhema's "pick, never type" rule).
 *
 * Why: everything else hangs off the venue. The time zone matters: the
 * thank you message goes out at 07:00 the venue's own time.
 *
 * Never: create a venue twice for one tap (the button waits for the save).
 */
'use client'

import { useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createVenue, type VenueKind } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'

// The usual ones first; every other zone is in the search box.
const USUAL_ZONES: [string, string][] = [
  ['Africa/Lagos', 'Lagos'],
  ['Africa/Accra', 'Accra'],
  ['Africa/Nairobi', 'Nairobi'],
  ['Africa/Johannesburg', 'Johannesburg'],
  ['Europe/London', 'London'],
  ['Asia/Dubai', 'Dubai'],
]

function allZones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone')
  } catch {
    return USUAL_ZONES.map(([zone]) => zone)
  }
}

export function SetupVenue({ db, onCreated }: { db: SupabaseClient; onCreated: () => void }) {
  const zones = useMemo(() => allZones(), [])
  const [name, setName] = useState('')
  const [kind, setKind] = useState<VenueKind>('hotel')
  const [zone, setZone] = useState('Africa/Lagos')
  const [other, setOther] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const tidy = name.replace(/\s+/g, ' ').trim()
    if (!tidy) return setProblem(`Please give the ${kind} its name.`)
    if (tidy.length > 120) return setProblem('Please use a shorter name.')
    if (!zones.includes(zone)) return setProblem('Please pick the time zone from the list.')
    setBusy(true)
    setProblem(null)
    const answer = await createVenue(db, tidy, kind, zone)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onCreated()
  }

  return (
    <form className={styles.panel} onSubmit={save} noValidate>
      <h1 className={styles.panelTitle}>Set up your venue</h1>
      <p className={styles.lead}>Three things, and your rooms come next.</p>

      <span className={styles.label}>It is a</span>
      <div className={styles.choices} role="radiogroup" aria-label="Kind of venue">
        {(['hotel', 'restaurant'] as const).map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            className={`${styles.choice} ${kind === k ? styles.choiceOn : ''}`}
            onClick={() => setKind(k)}
          >
            {k === 'hotel' ? 'Hotel' : 'Restaurant'}
          </button>
        ))}
      </div>

      <label className={styles.label} htmlFor="venue-name">
        Its name
      </label>
      <input
        id="venue-name"
        className={styles.field}
        value={name}
        maxLength={120}
        autoComplete="organization"
        onChange={(e) => setName(e.target.value)}
        autoFocus
      />

      <span className={styles.label}>Its time zone</span>
      <div className={styles.choices} role="radiogroup" aria-label="Time zone">
        {USUAL_ZONES.map(([z, label]) => (
          <button
            key={z}
            type="button"
            role="radio"
            aria-checked={!other && zone === z}
            className={`${styles.choice} ${!other && zone === z ? styles.choiceOn : ''}`}
            onClick={() => {
              setOther(false)
              setZone(z)
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={other}
          className={`${styles.choice} ${other ? styles.choiceOn : ''}`}
          onClick={() => {
            setOther(true)
            setZone('')
          }}
        >
          Other
        </button>
      </div>
      {other && (
        <>
          <label className={styles.label} htmlFor="venue-zone">
            Find the time zone (type a city)
          </label>
          <input
            id="venue-zone"
            className={styles.field}
            list="venue-zones"
            value={zone}
            onChange={(e) => setZone(e.target.value.trim())}
            autoFocus
          />
          <datalist id="venue-zones">
            {zones.map((z) => (
              <option key={z} value={z} />
            ))}
          </datalist>
        </>
      )}

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <button className={styles.primary} type="submit" disabled={busy}>
        {busy ? 'Setting up…' : `Set up my ${kind}`}
      </button>
    </form>
  )
}
