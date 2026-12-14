// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * services/ServicesPanel.tsx: each service as a card with "Ask about
 * this". Asking opens a short note (optional) and sends it to StellaXafe.
 *
 * Why: request 39 (Anthony, 2026-12-14).
 *
 * Never: let front desk ask (it starts a paid job; the database refuses
 * it too). They see the services and who can ask.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { askService, servicesFor, type Service } from '@/lib/services/data'
import type { Venue } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'
import own from './services.module.css'

type Props = { db: SupabaseClient; venue: Venue; canEdit: boolean }

export function ServicesPanel({ db, venue, canEdit }: Props) {
  const [asking, setAsking] = useState<Service | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [sent, setSent] = useState<string | null>(null)

  async function send() {
    if (!asking || busy) return
    setBusy(true)
    setProblem(null)
    const answer = await askService(db, venue.id, asking.key, note)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    setSent(
      `Thank you. We have your request for ${asking.title.toLowerCase()} and will be in touch.`,
    )
    setAsking(null)
    setNote('')
  }

  return (
    <section className={styles.panel} aria-label="Services">
      <h2 className={styles.panelTitle}>What we can build for you</h2>
      {!canEdit && (
        <p className={styles.quiet}>
          The owner, a manager or a supervisor can ask for any of these.
        </p>
      )}
      {sent && (
        <p className={styles.saved} role="status">
          {sent}
        </p>
      )}
      <ul className={own.cards}>
        {servicesFor(venue.kind).map((service) => (
          <li key={service.key} className={own.card}>
            <h3 className={own.title}>{service.title}</h3>
            <p className={own.line}>{service.line}</p>
            {canEdit && asking?.key !== service.key && (
              <button
                type="button"
                className={own.ask}
                aria-label={`Ask about ${service.title.toLowerCase()}`}
                onClick={() => {
                  setAsking(service)
                  setProblem(null)
                  setSent(null)
                }}
              >
                Ask about this
              </button>
            )}
            {asking?.key === service.key && (
              <div className={own.form}>
                <label className={styles.label} htmlFor="service-note">
                  Anything we should know? (optional)
                </label>
                <textarea
                  id="service-note"
                  className={styles.field}
                  rows={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                {problem && (
                  <p className={styles.problem} role="alert">
                    {problem}
                  </p>
                )}
                <div className={own.actions}>
                  <button
                    type="button"
                    className={styles.link}
                    onClick={() => {
                      setAsking(null)
                      setNote('')
                      setProblem(null)
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy}
                    onClick={() => void send()}
                  >
                    {busy ? 'Sending…' : 'Send request'}
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
