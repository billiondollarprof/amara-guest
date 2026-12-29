// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * DetailsPanel.tsx: what the TV tells guests about the venue: its name,
 * the Wi-Fi, breakfast hours and checkout time.
 *
 * A restaurant also sets how often its screens show the thank-you with the
 * QR code: every hour unless changed (Anthony, 2026-12-14).
 *
 * A hotel also lists the numbers to dial from the room phone.
 *
 * Why: the welcome and the concierge read these. Times are picked from the
 * usual ones with one tap, or typed in the time box.
 *
 * Meal times: the admin's are the standard and locked for front desk. A
 * meal the admin has not set, front desk may fill in here; it is kept on
 * this device only and offered at check in (lib/venues/meals.ts).
 *
 * Never: let front desk change the venue's own settings (the database
 * refuses). They read them as plain lines (DetailsFacts.tsx).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { everyWords, THANK_YOU_CHOICES, THANK_YOU_MAX, THANK_YOU_MIN } from '@amara/shared'
import { saveVenue, type Venue, type VenueChanges } from '@/lib/venues/data'
import {
  adminMeal,
  hhmm,
  MEALS,
  mealProblem,
  openMeals,
  rememberedMeals,
  rememberMeals,
  type MealTimes as Times,
} from '@/lib/venues/meals'
import { DetailsFacts } from './DetailsFacts'
import { DialNumbers, readyDial } from './DialNumbers'
import { MealTimes } from './MealTimes'
import { TimePick } from './TimePick'
import { Pick } from '@/lib/ui/Pick'
import styles from '@/lib/ui/panels.module.css'

const OTHER = 'other'

type Props = { db: SupabaseClient; venue: Venue; canEdit: boolean; onSaved: (v: Venue) => void }

// How often a restaurant's screens thank the room: the usual choices as
// buttons, or any number of minutes from 15 to 720 typed in Other.
function ThankYouPick({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled: boolean
  onChange: (v: string) => void
}) {
  const picked = THANK_YOU_CHOICES.map(String).includes(value)
  const [other, setOther] = useState(!picked)
  return (
    <div>
      <span className={styles.label} id="thank-you">
        Thank-you with the QR code on your screens
      </span>
      <Pick
        options={[
          ...THANK_YOU_CHOICES.map((m) => ({ value: String(m), label: everyWords(m) })),
          { value: OTHER, label: 'Other' },
        ]}
        value={other ? OTHER : value}
        labelledBy="thank-you"
        disabled={disabled}
        onPick={(m) => {
          setOther(m === OTHER)
          onChange(m === OTHER ? '' : m)
        }}
      />
      {other && (
        <input
          className={`${styles.field} ${styles.pickOther}`}
          inputMode="numeric"
          aria-label="Other, in minutes"
          placeholder="Minutes, 15 to 720"
          maxLength={3}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        />
      )}
    </div>
  )
}

// Admin: the venue's own times. Front desk: the admin's, and for any meal
// the admin left open, what this device remembers.
function startingMeals(venue: Venue, canEdit: boolean): Times {
  const remembered = canEdit ? {} : rememberedMeals(venue.id)
  const out: Times = {}
  for (const m of MEALS) {
    const set = adminMeal(venue, m.key)
    const t = set ?? remembered[m.key]
    if (t) out[m.key] = t
  }
  return out
}

export function DetailsPanel({ db, venue, canEdit, onSaved }: Props) {
  const [name, setName] = useState(venue.name)
  const [wifiName, setWifiName] = useState(venue.wifi_name ?? '')
  // Where it is, asked at set up; the location may be added here later.
  const [address, setAddress] = useState(venue.address ?? '')
  const [city, setCity] = useState(venue.city ?? '')
  const [country, setCountry] = useState(venue.country ?? '')
  const [wifiPassword, setWifiPassword] = useState(venue.wifi_password ?? '')
  // The admin's meal times; for front desk, a meal the admin left open
  // starts from what this device remembers.
  const [meals, setMeals] = useState<Times>(() => startingMeals(venue, canEdit))
  const [checkout, setCheckout] = useState(hhmm(venue.checkout_time))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [dial, setDial] = useState(venue.dial_numbers ?? [])
  const [thankYou, setThankYou] = useState(String(venue.thank_you_minutes))
  const isHotel = venue.kind === 'hotel'
  // Meals the admin has not set: front desk may fill these in.
  const open = canEdit ? [] : openMeals(venue)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const tidy = name.replace(/\s+/g, ' ').trim()
    if (!tidy) return setProblem('Please keep a name.')
    const place = {
      address: address.replace(/\s+/g, ' ').trim(),
      city: city.replace(/\s+/g, ' ').trim(),
      country: country.replace(/\s+/g, ' ').trim(),
    }
    if (canEdit && venue.city && !place.city) return setProblem('Please keep the city.')
    if (canEdit && venue.country && place.country.length < 2)
      return setProblem('Please keep the country.')
    for (const m of MEALS) {
      const wrong = mealProblem(m.label, meals[m.key] ?? { from: '', to: '' }, m.pastMidnight)
      if (isHotel && wrong) return setProblem(wrong)
    }
    // Front desk: the open meals are kept on this device, nothing else.
    if (!canEdit) {
      const kept: Times = {}
      for (const m of openMeals(venue)) {
        const t = meals[m.key]
        if (t?.from && t.to) kept[m.key] = t
      }
      rememberMeals(venue.id, kept)
      setProblem(null)
      return setSaved(true)
    }
    const minutes = Number(thankYou)
    if (!isHotel && !(minutes >= THANK_YOU_MIN && minutes <= THANK_YOU_MAX))
      return setProblem('Please pick how often, from 15 minutes to 12 hours (720 minutes).')
    setBusy(true)
    setProblem(null)
    setSaved(false)
    const changes: VenueChanges = {
      name: tidy,
      wifi_name: wifiName.trim() || null,
      wifi_password: wifiPassword.trim() || null,
      address: place.address || null,
      city: place.city || null,
      country: place.country || null,
    }
    if (isHotel) {
      const lines = readyDial(dial)
      if (typeof lines === 'string') {
        setBusy(false)
        return setProblem(lines)
      }
      changes.dial_numbers = lines
      for (const m of MEALS) {
        changes[`${m.key}_from`] = meals[m.key]?.from || null
        changes[`${m.key}_to`] = meals[m.key]?.to || null
      }
      changes.checkout_time = checkout || '12:00'
    } else {
      changes.thank_you_minutes = minutes
    }
    const answer = await saveVenue(db, venue.id, changes)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSaved(answer.data)
    setSaved(true)
  }

  return (
    <form className={styles.panel} onSubmit={save} noValidate>
      <h2 className={styles.panelTitle}>What guests are told</h2>
      {!canEdit && <DetailsFacts venue={venue} />}
      {canEdit && (
        <>
          <label className={styles.label} htmlFor="venue-name">
            Name
          </label>
          <input
            id="venue-name"
            className={styles.field}
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
          />
          <label className={styles.label} htmlFor="venue-address">
            Location (street and area)
          </label>
          <input
            id="venue-address"
            className={styles.field}
            value={address}
            maxLength={160}
            autoComplete="street-address"
            onChange={(e) => setAddress(e.target.value)}
          />
          <div className={styles.row}>
            <div>
              <label className={styles.label} htmlFor="venue-city">
                City
              </label>
              <input
                id="venue-city"
                className={styles.field}
                value={city}
                maxLength={80}
                autoComplete="address-level2"
                onChange={(e) => setCity(e.target.value)}
              />
            </div>
            <div>
              <label className={styles.label} htmlFor="venue-country">
                Country
              </label>
              <input
                id="venue-country"
                className={styles.field}
                value={country}
                maxLength={60}
                autoComplete="country-name"
                onChange={(e) => setCountry(e.target.value)}
              />
            </div>
          </div>
          <div className={styles.row}>
            <div>
              <label className={styles.label} htmlFor="wifi-name">
                Wi-Fi name
              </label>
              <input
                id="wifi-name"
                className={styles.field}
                value={wifiName}
                maxLength={64}
                onChange={(e) => setWifiName(e.target.value)}
              />
            </div>
            <div>
              <label className={styles.label} htmlFor="wifi-password">
                Wi-Fi password
              </label>
              <input
                id="wifi-password"
                className={styles.field}
                value={wifiPassword}
                maxLength={64}
                autoComplete="off"
                onChange={(e) => setWifiPassword(e.target.value)}
              />
            </div>
          </div>
        </>
      )}
      {isHotel && (
        <>
          <h3 className={styles.subTitle}>Meal times</h3>
          {!canEdit && open.length > 0 && (
            <p className={styles.quiet}>
              Meals not set by the admin can be filled in here. They are kept on this device and
              offered at each check in.
            </p>
          )}
          <MealTimes
            meals={MEALS.map((m) => m.key)}
            times={meals}
            locked={canEdit ? [] : MEALS.filter((m) => adminMeal(venue, m.key)).map((m) => m.key)}
            onChange={setMeals}
          />
          {canEdit && (
            <>
              <TimePick
                id="checkout"
                label="Checkout"
                value={checkout}
                usual={['11:00', '12:00']}
                disabled={false}
                onChange={setCheckout}
              />
              <DialNumbers rows={dial} disabled={false} onChange={setDial} />
            </>
          )}
        </>
      )}
      {!isHotel && canEdit && (
        <ThankYouPick value={thankYou} disabled={false} onChange={setThankYou} />
      )}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className={styles.saved} role="status">
          {canEdit ? 'Saved.' : 'Saved on this device.'}
        </p>
      )}
      {(canEdit || open.length > 0) && (
        <button className={styles.primary} type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      )}
    </form>
  )
}
