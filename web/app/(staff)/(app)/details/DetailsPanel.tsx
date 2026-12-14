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
 * Never: let front desk change these (the database refuses; the screen
 * shows them read only so nobody types for nothing).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { everyWords, THANK_YOU_CHOICES, THANK_YOU_MAX, THANK_YOU_MIN } from '@amara/shared'
import { saveVenue, type Venue, type VenueChanges } from '@/lib/venues/data'
import { DialNumbers, readyDial } from './DialNumbers'
import styles from '@/lib/ui/panels.module.css'

type Props = { db: SupabaseClient; venue: Venue; canEdit: boolean; onSaved: (v: Venue) => void }

// "07:00:00" from the database shows as "07:00" in the time box.
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '')

function TimePick({
  id,
  label,
  value,
  usual,
  disabled,
  onChange,
}: {
  id: string
  label: string
  value: string
  usual: string[]
  disabled: boolean
  onChange: (v: string) => void
}) {
  return (
    <div>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.choices}>
        {usual.map((t) => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            className={`${styles.choice} ${value === t ? styles.choiceOn : ''}`}
            onClick={() => onChange(t)}
          >
            {t}
          </button>
        ))}
        <input
          id={id}
          type="time"
          className={`${styles.field} ${styles.floorField}`}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}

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
  return (
    <div>
      <label className={styles.label} htmlFor="thank-you-minutes">
        Thank-you with the QR code on your screens
      </label>
      <div className={styles.choices}>
        {THANK_YOU_CHOICES.map((m) => (
          <button
            key={m}
            type="button"
            disabled={disabled}
            aria-pressed={value === String(m)}
            className={`${styles.choice} ${value === String(m) ? styles.choiceOn : ''}`}
            onClick={() => onChange(String(m))}
          >
            {everyWords(m)}
          </button>
        ))}
        <input
          id="thank-you-minutes"
          className={`${styles.field} ${styles.floorField}`}
          inputMode="numeric"
          aria-label="Other, in minutes"
          placeholder="Other, in minutes"
          maxLength={3}
          value={picked ? '' : value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
        />
      </div>
    </div>
  )
}

export function DetailsPanel({ db, venue, canEdit, onSaved }: Props) {
  const [name, setName] = useState(venue.name)
  const [wifiName, setWifiName] = useState(venue.wifi_name ?? '')
  const [wifiPassword, setWifiPassword] = useState(venue.wifi_password ?? '')
  const [breakfastFrom, setBreakfastFrom] = useState(hhmm(venue.breakfast_from))
  const [breakfastTo, setBreakfastTo] = useState(hhmm(venue.breakfast_to))
  const [checkout, setCheckout] = useState(hhmm(venue.checkout_time))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [dial, setDial] = useState(venue.dial_numbers ?? [])
  const [thankYou, setThankYou] = useState(String(venue.thank_you_minutes))
  const isHotel = venue.kind === 'hotel'

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const tidy = name.replace(/\s+/g, ' ').trim()
    if (!tidy) return setProblem('Please keep a name.')
    if (breakfastFrom && breakfastTo && breakfastTo <= breakfastFrom)
      return setProblem('Breakfast should end after it starts.')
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
    }
    if (isHotel) {
      const lines = readyDial(dial)
      if (typeof lines === 'string') {
        setBusy(false)
        return setProblem(lines)
      }
      changes.dial_numbers = lines
      changes.breakfast_from = breakfastFrom || null
      changes.breakfast_to = breakfastTo || null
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
      {!canEdit && <p className={styles.quiet}>Only the owner or a manager can change these.</p>}
      <label className={styles.label} htmlFor="venue-name">
        Name
      </label>
      <input
        id="venue-name"
        className={styles.field}
        value={name}
        maxLength={120}
        disabled={!canEdit}
        onChange={(e) => setName(e.target.value)}
      />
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
            disabled={!canEdit}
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
            disabled={!canEdit}
            onChange={(e) => setWifiPassword(e.target.value)}
          />
        </div>
      </div>
      {isHotel && (
        <>
          <TimePick
            id="breakfast-from"
            label="Breakfast starts"
            value={breakfastFrom}
            usual={['06:30', '07:00']}
            disabled={!canEdit}
            onChange={setBreakfastFrom}
          />
          <TimePick
            id="breakfast-to"
            label="Breakfast ends"
            value={breakfastTo}
            usual={['10:00', '10:30']}
            disabled={!canEdit}
            onChange={setBreakfastTo}
          />
          <TimePick
            id="checkout"
            label="Checkout"
            value={checkout}
            usual={['11:00', '12:00']}
            disabled={!canEdit}
            onChange={setCheckout}
          />
          <DialNumbers rows={dial} disabled={!canEdit} onChange={setDial} />
        </>
      )}
      {!isHotel && <ThankYouPick value={thankYou} disabled={!canEdit} onChange={setThankYou} />}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className={styles.saved} role="status">
          Saved.
        </p>
      )}
      {canEdit && (
        <button className={styles.primary} type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      )}
    </form>
  )
}
