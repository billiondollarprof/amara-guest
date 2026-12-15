// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * SetupVenue.tsx: the first screen for whoever registers a venue. Say who
 * you are there (owner, manager or admin), name the hotel or restaurant,
 * say which it is, then where it is: country, city and location. Then its
 * time zone. One tap each where it can be (Rhema's "pick, never type").
 *
 * Why: Anthony, 2026-12-15 (OPEN.md 46): the person who registers "can be
 * asked during registration who ... is the owner, the manager or the
 * admin ... because they have the admin access they will be able to invite
 * the others." Country, city and location as Amara asks state and city.
 * No phone number here: it comes later, when messaging starts. The time
 * zone matters: the thank you message goes out at 07:00 the venue's own
 * time, so picking the country picks its usual zone too.
 *
 * Never: create a venue twice for one tap (the button waits for the save).
 */
'use client'

import { useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { registerVenue, type Registrant, type VenueKind } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'

// ===== 1. The choices ========================================================
const WHO: [Registrant, string][] = [
  ['owner', 'The owner'],
  ['manager', 'A manager'],
  ['admin', 'The admin'],
]

// The usual countries first, each with its usual time zone and cities.
// Every other country is typed with Other.
const COUNTRIES: { name: string; zone: string; cities: string[] }[] = [
  {
    name: 'Nigeria',
    zone: 'Africa/Lagos',
    cities: [
      'Lagos',
      'Abuja',
      'Port Harcourt',
      'Ibadan',
      'Benin City',
      'Enugu',
      'Calabar',
      'Uyo',
      'Owerri',
      'Kano',
    ],
  },
  { name: 'Ghana', zone: 'Africa/Accra', cities: ['Accra', 'Kumasi', 'Takoradi', 'Cape Coast'] },
  { name: 'Kenya', zone: 'Africa/Nairobi', cities: ['Nairobi', 'Mombasa', 'Kisumu'] },
  {
    name: 'South Africa',
    zone: 'Africa/Johannesburg',
    cities: ['Johannesburg', 'Cape Town', 'Durban', 'Pretoria'],
  },
  {
    name: 'United Kingdom',
    zone: 'Europe/London',
    cities: ['London', 'Manchester', 'Birmingham', 'Edinburgh'],
  },
  { name: 'United Arab Emirates', zone: 'Asia/Dubai', cities: ['Dubai', 'Abu Dhabi', 'Sharjah'] },
]

// The usual zones first; every other zone is in the search box.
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

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()

// ===== 2. The screen =========================================================
export function SetupVenue({ db, onCreated }: { db: SupabaseClient; onCreated: () => void }) {
  const zones = useMemo(() => allZones(), [])
  const [who, setWho] = useState<Registrant | null>(null)
  const [name, setName] = useState('')
  const [kind, setKind] = useState<VenueKind>('hotel')
  const [country, setCountry] = useState('Nigeria')
  const [otherCountry, setOtherCountry] = useState(false)
  const [city, setCity] = useState('')
  const [address, setAddress] = useState('')
  const [zone, setZone] = useState('Africa/Lagos')
  const [otherZone, setOtherZone] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const cities = COUNTRIES.find((c) => c.name === country)?.cities ?? []

  function pickCountry(next: string | null) {
    setProblem(null)
    if (next === null) {
      setOtherCountry(true)
      setCountry('')
      return
    }
    setOtherCountry(false)
    setCountry(next)
    // Its usual time zone comes with it; it can still be changed below.
    const zoneOf = COUNTRIES.find((c) => c.name === next)?.zone
    if (zoneOf) {
      setOtherZone(false)
      setZone(zoneOf)
    }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!who) return setProblem('Please say who you are here.')
    const venueName = tidy(name)
    if (!venueName) return setProblem(`Please give the ${kind} its name.`)
    if (venueName.length > 120) return setProblem('Please use a shorter name.')
    const countryName = tidy(country)
    if (countryName.length < 2 || countryName.length > 60)
      return setProblem('Please pick the country.')
    const cityName = tidy(city)
    if (!cityName) return setProblem('Please give the city.')
    if (cityName.length > 80) return setProblem('Please use a shorter city name.')
    const place = tidy(address)
    if (place.length > 160) return setProblem('Please use a shorter address.')
    if (!zones.includes(zone)) return setProblem('Please pick the time zone from the list.')
    setBusy(true)
    setProblem(null)
    const answer = await registerVenue(db, {
      name: venueName,
      kind,
      timezone: zone,
      role: who,
      country: countryName,
      city: cityName,
      address: place,
    })
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onCreated()
  }

  return (
    <form className={styles.panel} onSubmit={save} noValidate>
      <h1 className={styles.panelTitle}>Set up your venue</h1>
      <p className={styles.lead}>A few things, and your rooms come next.</p>

      <span className={styles.label}>You are</span>
      <div className={styles.choices} role="radiogroup" aria-label="Who you are here">
        {WHO.map(([w, words]) => (
          <button
            key={w}
            type="button"
            role="radio"
            aria-checked={who === w}
            className={`${styles.choice} ${who === w ? styles.choiceOn : ''}`}
            onClick={() => {
              setWho(w)
              setProblem(null)
            }}
          >
            {words}
          </button>
        ))}
      </div>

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
        onChange={(e) => {
          setName(e.target.value)
          setProblem(null)
        }}
      />

      <span className={styles.label}>Country</span>
      <div className={styles.choices} role="radiogroup" aria-label="Country">
        {COUNTRIES.map((c) => (
          <button
            key={c.name}
            type="button"
            role="radio"
            aria-checked={!otherCountry && country === c.name}
            className={`${styles.choice} ${!otherCountry && country === c.name ? styles.choiceOn : ''}`}
            onClick={() => pickCountry(c.name)}
          >
            {c.name}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={otherCountry}
          className={`${styles.choice} ${otherCountry ? styles.choiceOn : ''}`}
          onClick={() => pickCountry(null)}
        >
          Other
        </button>
      </div>
      {otherCountry && (
        <>
          <label className={styles.label} htmlFor="venue-country">
            Which country?
          </label>
          <input
            id="venue-country"
            className={styles.field}
            value={country}
            maxLength={60}
            autoComplete="country-name"
            onChange={(e) => {
              setCountry(e.target.value)
              setProblem(null)
            }}
            autoFocus
          />
        </>
      )}

      <label className={styles.label} htmlFor="venue-city">
        City
      </label>
      <input
        id="venue-city"
        className={styles.field}
        list="venue-cities"
        value={city}
        maxLength={80}
        autoComplete="address-level2"
        onChange={(e) => {
          setCity(e.target.value)
          setProblem(null)
        }}
      />
      <datalist id="venue-cities">
        {cities.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>

      <label className={styles.label} htmlFor="venue-address">
        Location (street and area, or add it later)
      </label>
      <input
        id="venue-address"
        className={styles.field}
        value={address}
        maxLength={160}
        autoComplete="street-address"
        onChange={(e) => {
          setAddress(e.target.value)
          setProblem(null)
        }}
      />

      <span className={styles.label}>Its time zone</span>
      <div className={styles.choices} role="radiogroup" aria-label="Time zone">
        {USUAL_ZONES.map(([z, label]) => (
          <button
            key={z}
            type="button"
            role="radio"
            aria-checked={!otherZone && zone === z}
            className={`${styles.choice} ${!otherZone && zone === z ? styles.choiceOn : ''}`}
            onClick={() => {
              setOtherZone(false)
              setZone(z)
            }}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          role="radio"
          aria-checked={otherZone}
          className={`${styles.choice} ${otherZone ? styles.choiceOn : ''}`}
          onClick={() => {
            setOtherZone(true)
            setZone('')
          }}
        >
          Other
        </button>
      </div>
      {otherZone && (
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
