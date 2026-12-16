// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/ConciergeItems.tsx: what the Concierge on the hotel's TVs offers
 * (BUILD 4.2). One tick per thing a guest can ask for, by group, every one
 * ticked until the admin takes it off.
 *
 * Why: PLAN.md section 7: "The hotel switches items on and off." A hotel
 * with no laundry or no airport car takes that tile off, and guests never
 * ask for what is not there. Ticks as in the Team's access ticks (Rhema's
 * AccessTicks, studied there), so the admin already knows how they work.
 *
 * Never: save for someone without admin access (the database refuses too;
 * the ticks show read only); offer anything outside shared/concierge.ts.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { CONCIERGE_GROUPS, CONCIERGE_ITEMS } from '@amara/shared'
import { saveVenue, type Venue } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'
import own from './concierge.module.css'

type Props = { db: SupabaseClient; venue: Venue; canEdit: boolean; onSaved: (v: Venue) => void }

export function ConciergeItems({ db, venue, canEdit, onSaved }: Props) {
  const [off, setOff] = useState<string[]>(venue.concierge_off ?? [])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  function flip(kind: string, on: boolean) {
    setSaved(false)
    setOff((now) => (on ? now.filter((k) => k !== kind) : [...now, kind]))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setProblem(null)
    const answer = await saveVenue(db, venue.id, { concierge_off: off })
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSaved(answer.data)
    setSaved(true)
  }

  const on = CONCIERGE_ITEMS.length - off.length
  return (
    <form className={styles.panel} onSubmit={save} aria-label="Concierge" noValidate>
      <h2 className={styles.panelTitle}>Concierge</h2>
      <p className={styles.quiet}>
        What guests can ask for from the TV in their room. Take off anything your hotel does not
        offer. {on} of {CONCIERGE_ITEMS.length} on.{!canEdit && ' Your admin chooses these.'}
      </p>
      <div className={own.groups}>
        {CONCIERGE_GROUPS.map((group) => (
          <fieldset key={group} className={own.group}>
            <legend className={styles.label}>{group}</legend>
            {CONCIERGE_ITEMS.filter((i) => i.group === group).map((item) => (
              <label key={item.kind} className={own.tick}>
                <input
                  type="checkbox"
                  checked={!off.includes(item.kind)}
                  disabled={!canEdit}
                  onChange={(e) => flip(item.kind, e.target.checked)}
                />
                <span>
                  {item.title}
                  <small className={own.line}>{item.line}</small>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className={styles.saved} role="status">
          Saved. The TVs show it the next time a guest opens the Concierge.
        </p>
      )}
      {canEdit && (
        <button className={styles.primary} type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save the Concierge'}
        </button>
      )}
    </form>
  )
}
