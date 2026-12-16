// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * StayWindow.tsx: the floating window for one room on Check-Ins. A free
 * room asks for the guest's name and phone, and the times of any meal the
 * admin has not set (this device remembers the last ones typed); at a
 * hotel, also what was paid and how (check in takes money,
 * BOOKINGS-AND-BILLS.md section 2). A room with a guest asks to confirm
 * Check out.
 *
 * Why: Rhema's rule (2026-12-02): anything that asks "are you sure" is a
 * window in the middle that blocks the page, says what will happen, then
 * asks. Checking in is a small form, so it lives in the same window.
 *
 * Never: show another guest's details in this room's window, or check in
 * twice on a double tap (the button is busy, and the database refuses it).
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { visitWords } from '@amara/shared'
import { checkIn, checkOut, type CheckedIn, type OpenStay } from '@/lib/stays/data'
import { checkInPaid } from '@/lib/bookings/money'
import { PayFields, readPay, type Pay } from './PayFields'
import { nudgeTvs } from '@/lib/stays/nudge'
import type { Room, Venue } from '@/lib/venues/data'
import {
  MEALS,
  mealProblem,
  mealsToSend,
  openMeals,
  rememberedMeals,
  rememberMeals,
} from '@/lib/venues/meals'
import { MealTimes } from '../details/MealTimes'
import { PinWindow } from '@/lib/ui/PinWindow'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  room: Room
  stay: OpenStay | null
  onCheckedIn: (name: string, done: CheckedIn) => void
  onCheckedOut: (name: string) => void
  onClose: () => void
}

export function StayWindow({ db, venue, room, stay, onCheckedIn, onCheckedOut, onClose }: Props) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  // Meals the admin has not set: typed here, starting from what this
  // device remembers from the last check in.
  const open = openMeals(venue)
  const [meals, setMeals] = useState(() => rememberedMeals(venue.id))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // A hotel takes money at check in; a restaurant seats the guest.
  const takesMoney = venue.kind === 'hotel'
  const [pay, setPay] = useState<Pay>({ amount: '', method: null })

  // Escape closes the window, as people expect.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, busy])

  // ===== 1. Check in =========================================================
  async function submitIn(event: React.FormEvent) {
    event.preventDefault()
    const tidy = name.trim().replace(/\s+/g, ' ')
    if (!tidy) return setProblem('Please give the guest’s name.')
    for (const m of MEALS.filter((x) => open.some((o) => o.key === x.key))) {
      const wrong = mealProblem(m.label, meals[m.key] ?? { from: '', to: '' }, m.pastMidnight)
      if (wrong) return setProblem(wrong)
    }
    const money = takesMoney ? readPay(pay) : null
    if (typeof money === 'string') return setProblem(money)
    const typed = mealsToSend(venue, meals)
    setBusy(true)
    setProblem(null)
    const answer = money
      ? await checkInPaid(db, venue.id, room.id, tidy, phone, typed, money.minor, money.method!)
      : await checkIn(db, venue.id, room.id, tidy, phone, typed)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    nudgeTvs(db, venue.id)
    rememberMeals(venue.id, typed)
    onCheckedIn(tidy, answer.data)
  }

  // ===== 2. Check out, with the PIN (HOTEL-OPS.md item 1) =====================
  if (stay) {
    return (
      <PinWindow
        title={`Check out ${stay.guest.name}?`}
        why={`${room.number} becomes free and its TV goes back to the welcome screen. ${visitWords(stay.visit_number)}.`}
        action="Check out"
        doing="Checking out…"
        run={async (pin) => (await checkOut(db, stay.id, pin)).problem}
        onDone={() => {
          nudgeTvs(db, venue.id)
          onCheckedOut(stay.guest.name)
        }}
        onCancel={onClose}
      />
    )
  }

  return (
    <div className={styles.backdrop} onClick={() => !busy && onClose()}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="stay-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={submitIn} noValidate>
          <h2 id="stay-window-title" className={styles.panelTitle}>
            Check in to {room.number}
          </h2>
          <label className={styles.label} htmlFor="guest-name">
            Guest’s name
          </label>
          <input
            id="guest-name"
            className={styles.field}
            value={name}
            maxLength={80}
            autoComplete="off"
            autoFocus
            onChange={(e) => setName(e.target.value)}
          />
          <label className={styles.label} htmlFor="guest-phone">
            WhatsApp number (so we know them next time)
          </label>
          <input
            id="guest-phone"
            className={styles.field}
            value={phone}
            type="tel"
            inputMode="tel"
            maxLength={24}
            autoComplete="off"
            placeholder="0803 123 4567"
            onChange={(e) => setPhone(e.target.value)}
          />
          {open.length > 0 && (
            <MealTimes
              meals={open.map((m) => m.key)}
              times={meals}
              idPrefix="stay-"
              onChange={setMeals}
            />
          )}
          {takesMoney && (
            <PayFields
              idPrefix="stay-pay-"
              currency={venue.currency}
              pay={pay}
              amountLabel="Paid now"
              onChange={(p) => {
                setProblem(null)
                setPay(p)
              }}
            />
          )}
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          <div className={styles.windowActions}>
            <button type="button" className={styles.link} disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primary} disabled={busy}>
              {busy ? 'Checking in…' : 'Check in'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
