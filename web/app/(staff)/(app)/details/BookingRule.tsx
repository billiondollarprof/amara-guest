// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/BookingRule.tsx: what a booking must pay to keep its room, the
 * hotel's own rule (BOOKINGS-AND-BILLS.md section 2): paid in full, part
 * payment, or no payment. Admin access changes it; everyone else sees it.
 *
 * Why: Anthony, 2026-12-16: "hotel-set booking payment (full, part or
 * none)". The rule decides when a booked room is held, so nobody else may
 * have it, and when it can go to a walk-in.
 *
 * Never: save a rule the database does not know (set_booking_rule checks
 * it, and admin access).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { RULES, setBookingRule, type BookingRule as Rule } from '@/lib/bookings/money'
import type { Venue } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  canEdit: boolean
  onSaved: (v: Venue) => void
}

export function BookingRule({ db, venue, canEdit, onSaved }: Props) {
  const now: Rule = venue.booking_payment ?? 'none'
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

  async function pick(rule: Rule) {
    if (rule === now || busy) return
    setBusy(true)
    setProblem(null)
    setSaved(false)
    const answer = await setBookingRule(db, venue.id, rule)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    setSaved(true)
    onSaved({ ...venue, booking_payment: rule })
  }

  return (
    <section className={styles.panel} aria-label="Payment at booking">
      <h2 className={styles.panelTitle}>Payment at booking</h2>
      <p className={styles.quiet}>
        What a booking must pay to keep its room. Until then, the room can go to a walk-in.
      </p>
      <div className={styles.choices} role="group" aria-label="Payment at booking">
        {RULES.map((r) => (
          <button
            key={r.key}
            type="button"
            aria-pressed={now === r.key}
            className={chip(now === r.key)}
            disabled={!canEdit || busy}
            onClick={() => void pick(r.key)}
          >
            {r.label}
          </button>
        ))}
      </div>
      <p className={styles.quiet}>{RULES.find((r) => r.key === now)?.line}</p>
      {!canEdit && <p className={styles.quiet}>Only someone with admin access can change this.</p>}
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
    </section>
  )
}
