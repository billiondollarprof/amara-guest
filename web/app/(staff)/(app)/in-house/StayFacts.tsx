// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/StayFacts.tsx: the top of a guest's window: room, phone, when they
 * came, when they are due out, and changing that from a drop down.
 *
 * Why: split from GuestWindow.tsx (2026-12-22). The row of nights became a
 * drop down by Anthony's look rule: more than 3 or 4 choices is a list.
 *
 * Never: save the day already set again; offer a day before they came.
 */
'use client'

import { useState } from 'react'
import { dayIn, nightWords } from '@amara/shared'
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

const NIGHTS = [1, 2, 3, 4, 5, 6, 7, 14]

// The day a number of nights after the day given (YYYY-MM-DD).
function plusNights(day: string, nights: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + nights)
  return d.toISOString().slice(0, 10)
}

export function StayFacts({ venue, guest, canChange, busy, onDay }: Props) {
  const { stay } = guest
  const [other, setOther] = useState(false)
  const came = dayIn(new Date(stay.checked_in_at), venue.timezone)
  const usual = NIGHTS.map((n) => ({ n, day: plusNights(came, n) }))
  const out = stay.expected_checkout
  const isUsual = !!out && usual.some((u) => u.day === out)
  const showDay = other || (!!out && !isUsual)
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
          <dt>Due out</dt>
          <dd>{out ? dayWords(out) : 'Not set yet'}</dd>
        </div>
      </dl>
      {canChange && (
        <>
          <label className={styles.label} htmlFor="due-out-pick">
            Extend or shorten the stay
          </label>
          <select
            id="due-out-pick"
            className={styles.field}
            value={showDay ? 'other' : (out ?? '')}
            disabled={busy}
            onChange={(e) => {
              if (e.target.value === 'other') return setOther(true)
              setOther(false)
              onDay(e.target.value)
            }}
          >
            {!out && (
              <option value="" disabled>
                Pick how long
              </option>
            )}
            {usual.map((u) => (
              <option key={u.n} value={u.day}>
                {nightWords(u.n)}, out {dayWords(u.day)}
              </option>
            ))}
            <option value="other">Another day</option>
          </select>
          {showDay && (
            <input
              type="date"
              aria-label="Another checkout day"
              className={`${styles.field} ${own.otherDay}`}
              min={plusNights(came, 1)}
              max={plusNights(came, 366)}
              value={out ?? ''}
              disabled={busy}
              onChange={(e) => onDay(e.target.value)}
            />
          )}
        </>
      )}
    </>
  )
}
