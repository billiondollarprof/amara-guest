// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * OpinionsPanel.tsx: the list of Private Opinions, with the five faces
 * counted at the top, a filter, and Mark handled. A hotel guest's card opens
 * on a tap, with their number and a WhatsApp message (ContactGuest.tsx).
 *
 * Why: a manager opening this should see first what needs them: an
 * unhappy guest nobody has dealt with (shared/opinions.ts, opinionOrder).
 * Front desk and admin access mark one handled; it then drops back into
 * the list, newest first.
 *
 * Never: show a guest's phone before the card is opened; write the guest's note as code (React shows
 * it as text); let a plain supervisor mark one (the database refuses too).
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { MOODS, needsAttention, opinionCounts, opinionOrder } from '@amara/shared'
import { listOpinions, markHandled, type Opinion } from '@/lib/opinions/data'
import type { VenueKind } from '@/lib/venues/data'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Pick } from '@/lib/ui/Pick'
import { ContactGuest } from './ContactGuest'
import styles from '@/lib/ui/panels.module.css'
import own from './opinions.module.css'
import contact from './contact.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  venueName: string
  kind: VenueKind
  timezone: string
  canMark: boolean
}
type Filter = 'all' | 'attention' | 'unhappy' | 'notes'

function when(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  }).format(new Date(iso))
}

export function OpinionsPanel({ db, venueId, venueName, kind, timezone, canMark }: Props) {
  const [list, setList] = useState<Opinion[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  // The card that is open, one at a time.
  const [opened, setOpened] = useState<string | null>(null)
  // The one waiting for "Are you sure?" (HOTEL-OPS.md item 1).
  const [asking, setAsking] = useState<Opinion | null>(null)

  // ===== 1. Load ==============================================================
  const load = useCallback(async () => {
    const answer = await listOpinions(db, venueId)
    if (answer.problem !== null) setProblem(answer.problem)
    else {
      setProblem(null)
      setList(answer.data)
    }
  }, [db, venueId])
  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  // ===== 2. Mark handled, once ===============================================
  async function handle(x: Opinion): Promise<string | null> {
    const answer = await markHandled(db, x.id)
    if (answer.problem !== null) return answer.problem
    setList((all) =>
      (all ?? []).map((y) => (y.id === x.id ? { ...y, attended_at: answer.data } : y)),
    )
    return null
  }

  if (!list && problem)
    return (
      <p className={styles.problem} role="alert">
        {problem}{' '}
        <button type="button" className={styles.link} onClick={() => void load()}>
          Try again
        </button>
      </p>
    )
  if (!list) return <p className={styles.quiet}>Loading Private Opinions…</p>

  // ===== 3. What shows =======================================================
  const counts = opinionCounts(list)
  const shown = opinionOrder(list).filter((o) => {
    if (filter === 'attention') return needsAttention(o)
    if (filter === 'unhappy') return o.mood <= 2
    if (filter === 'notes') return Boolean(o.note)
    return true
  })
  const filters: [Filter, string][] = [
    ['all', `All (${list.length})`],
    ['attention', `Needs attention (${counts.attention})`],
    ['unhappy', 'Unhappy'],
    ['notes', 'With a note'],
  ]
  const where = (o: Opinion) => {
    if (!o.room) return ''
    if (kind === 'restaurant') return o.room.name ?? `Screen ${o.room.number}`
    if (!o.room.area) return `Room ${o.room.number}`
    return o.said_room ? `${o.room.number} · says room ${o.said_room}` : o.room.number
  }

  return (
    <section className={styles.panel} aria-label="Private Opinions">
      <ul className={own.faces} aria-label="How guests felt">
        {MOODS.map((m) => (
          <li key={m.mood} className={own.faceCount}>
            <span className={own.faceBig} aria-hidden="true">
              {m.face}
            </span>
            <span className={own.faceNumber}>{counts.byMood[m.mood - 1]}</span>
            <span className={own.faceWord}>{m.word}</span>
          </li>
        ))}
      </ul>

      <Pick
        options={filters.map(([f, words]) => ({ value: f, label: words }))}
        value={filter}
        label="Show"
        caption="Show"
        onPick={setFilter}
      />

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}

      {list.length === 0 ? (
        <p className={styles.quiet}>
          No opinions yet.{' '}
          {kind === 'hotel'
            ? 'After a guest’s first day, their TV invites them to share one.'
            : 'Your screens invite guests to share one, once an hour.'}
        </p>
      ) : shown.length === 0 ? (
        <p className={styles.quiet}>
          {filter === 'attention' ? 'Nothing needs attention. Well done.' : 'None here.'}
        </p>
      ) : (
        <ul className={own.list}>
          {shown.map((o) => {
            const mood = MOODS.find((m) => m.mood === o.mood)
            const attention = needsAttention(o)
            const guest = o.stay?.guest
            const isOpen = opened === o.id
            return (
              <li key={o.id} className={`${own.card} ${attention ? own.attention : ''}`}>
                <span className={own.face} aria-hidden="true">
                  {mood?.face}
                </span>
                <div className={own.body}>
                  <p className={own.top}>
                    <strong>{mood?.word}</strong>
                    <span className={own.where}>
                      {[where(o), guest?.name].filter(Boolean).join(' · ')}
                    </span>
                  </p>
                  {o.note && <p className={own.note}>{o.note}</p>}
                  <p className={own.meta}>
                    {when(o.created_at, timezone)}
                    {o.attended_at && ` · Handled ${when(o.attended_at, timezone)}`}
                  </p>
                  {guest && (
                    <button
                      type="button"
                      className={contact.open}
                      aria-label={`Contact guest, ${guest.name}`}
                      aria-expanded={isOpen}
                      aria-controls={`contact-${o.id}`}
                      onClick={() => setOpened(isOpen ? null : o.id)}
                    >
                      Contact guest
                      <span className={contact.arrow} aria-hidden="true" />
                    </button>
                  )}
                </div>
                {attention && (
                  <div className={own.side}>
                    <span className={own.flag}>Needs attention</span>
                    {canMark && (
                      <button type="button" className={own.handle} onClick={() => setAsking(o)}>
                        Mark handled
                      </button>
                    )}
                  </div>
                )}
                {guest && isOpen && (
                  <ContactGuest
                    id={`contact-${o.id}`}
                    venue={venueName}
                    name={guest.name}
                    phone={guest.phone}
                    mood={o.mood}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      {asking && (
        <ConfirmWindow
          title="Mark this opinion handled?"
          why="It moves down the list with your name and the time. This cannot be undone."
          action="Mark handled"
          doing="Marking…"
          run={() => handle(asking)}
          onDone={() => setAsking(null)}
          onCancel={() => setAsking(null)}
        />
      )}
    </section>
  )
}
