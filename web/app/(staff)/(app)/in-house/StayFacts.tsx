// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/StayFacts.tsx: the top of a guest's window: room, phone, when they
 * came, the day they leave, and Change beside it, which opens a drop down of
 * days.
 *
 * Why: Anthony, 2026-12-23, of "Extend or shorten the stay" and a number of
 * nights: "does it mean that you're adding extra days to the guest?" So each
 * choice is a day, and says how many nights more or less it is.
 *
 * Never: save the day already set again; offer a day before they came.
 */
'use client'

import { useState } from 'react'
import { dayIn, daysBetween, nightWords } from '@amara/shared'
import type { Venue } from '@/lib/venues/data'
import { dayWords, type GuestInHouse } from './useInHouse'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

type Props = {
  venue: Venue
  guest: GuestInHouse
  // Shows the drop down: front desk or admin access, nothing else open.
  canChange: boolean
  busy: boolean
  onDay: (day: string) => void
}

// How far past the day they leave now the drop down goes; then Another day.
const AHEAD = 7

// The day a number of nights after the day given (YYYY-MM-DD).
function plusNights(day: string, nights: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + nights)
  return d.toISOString().slice(0, 10)
}

export function StayFacts({ venue, guest, canChange, busy, onDay }: Props) {
  const { stay } = guest
  // Changing the day they leave: closed until asked for.
  const [changing, setChanging] = useState(false)
  const [other, setOther] = useState(false)
  const out = stay.expected_checkout
  const came = dayIn(new Date(stay.checked_in_at), venue.timezone)
  const today = dayIn(new Date(), venue.timezone)
  // The soonest is today, or the day after they came.
  const soonest = today > came ? today : plusNights(came, 1)
  const base = out && out > soonest ? out : soonest
  const days: string[] = []
  for (let d = soonest; d <= plusNights(base, AHEAD) && days.length < 21; d = plusNights(d, 1))
    days.push(d)
  // "2 nights more", "1 night less", beside each day.
  const against = (day: string) => {
    if (!out) return nightWords(daysBetween(came, day))
    const n = daysBetween(out, day)
    if (n === 0) return 'as it is now'
    return `${nightWords(Math.abs(n))} ${n > 0 ? 'more' : 'less'}`
  }
  const pick = (day: string) => {
    setOther(false)
    setChanging(false)
    onDay(day)
  }
  const cameAt = new Date(stay.checked_in_at).toLocaleString('en-GB', {
    timeZone: venue.timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })

  return (
    <>
      <dl className={own.facts}>
        <div>
          <dt>Room</dt>
          <dd>
            {guest.room?.number ?? '?'}
            {guest.type ? `, ${guest.type.name}` : ''}
          </dd>
        </div>
        <div className={own.phoneFact}>
          <dt>Phone</dt>
          <dd className={own.phone}>
            {stay.guest.phone ? (
              <a href={`tel:${stay.guest.phone}`}>{stay.guest.phone}</a>
            ) : (
              'Not given'
            )}
          </dd>
        </div>
        <div className={own.cameFact}>
          <dt>Checked in</dt>
          <dd>{cameAt}</dd>
        </div>
        <div>
          <dt>Leaving</dt>
          <dd className={own.leaving}>
            {out ? dayWords(out) : 'Not set yet'}
            {canChange && (
              <button
                type="button"
                className={own.change}
                disabled={busy}
                aria-expanded={changing}
                aria-label={`${out ? 'Change' : 'Set'} the day they leave`}
                onClick={() => {
                  setChanging((now) => !now)
                  setOther(false)
                }}
              >
                {changing ? 'Cancel' : out ? 'Change' : 'Set'}
              </button>
            )}
          </dd>
        </div>
      </dl>
      {canChange && changing && (
        <>
          <label className={styles.label} htmlFor="leaving-on">
            {out ? 'They now leave on' : 'They leave on'}
          </label>
          <select
            id="leaving-on"
            className={styles.field}
            value={other ? 'other' : out && days.includes(out) ? out : ''}
            disabled={busy}
            onChange={(e) => (e.target.value === 'other' ? setOther(true) : pick(e.target.value))}
          >
            <option value="" disabled>
              Pick a day
            </option>
            {days.map((d) => (
              <option key={d} value={d}>
                {dayWords(d)}, {against(d)}
              </option>
            ))}
            <option value="other">Another day</option>
          </select>
          {other && (
            <input
              type="date"
              aria-label="Another day to leave"
              className={`${styles.field} ${own.otherDay}`}
              min={soonest}
              max={plusNights(came, 366)}
              disabled={busy}
              // A day typed by hand is saved when the box is left, so half a
              // date is never sent.
              onBlur={(e) => e.target.value && e.target.validity.valid && pick(e.target.value)}
            />
          )}
        </>
      )}
    </>
  )
}
