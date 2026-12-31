// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/ActivityPanel.tsx: the activity log. Who did what and when, a day at
 * a time, for everybody or for one person. A tab in Admin, and on the Team
 * page for a supervisor who sees everything.
 *
 * Why: Anthony, 2026-12-23: the log says who removed whom. Rhema's
 * ActivityTab, PersonHistory and LogLine (web/app/admin/_parts) studied: the
 * days, a line each, Show earlier, and it updates by itself.
 *
 * Never: show a guest's name (the database sends none), or offer to change
 * or delete a line.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import { worthSaying } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import { activityActor, activityWords, countedWhen, type ActivityLine } from '@amara/shared'
import { ACTIVITY_PAGE, loadActivity } from '@/lib/venues/activity'
import type { Venue } from '@/lib/venues/data'
import { listTeam, nameOf, type Member } from '@/lib/venues/team'
import { Cut } from '@/lib/ui/Cut'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'

// New lines are looked for this often while the log is open.
const EVERY_MS = 20_000

type Props = {
  db: SupabaseClient
  venue: Venue
  // Opened from a person's window: only what they did.
  startWith?: string | null
}

export function ActivityPanel({ db, venue, startWith = null }: Props) {
  const [who, setWho] = useState(startWith ?? '')
  const [people, setPeople] = useState<Member[]>([])
  const [lines, setLines] = useState<ActivityLine[] | null>(null)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const person = who || null

  // ===== 1. The people, for the drop down =====================================
  useEffect(() => {
    let current = true
    void listTeam(db, venue.id).then((t) => current && setPeople(t.data ?? []))
    return () => {
      current = false
    }
  }, [db, venue.id])

  // ===== 2. The newest lines, now and every 20 seconds ========================
  useEffect(() => {
    let current = true
    async function newest() {
      const answer = await loadActivity(db, venue.id, { person })
      if (!current) return
      setProblem(answer.problem)
      if (!answer.lines) return
      const fresh = answer.lines
      setLines((now) => {
        // Lines already shown further back stay, unless too much came in
        // between to join them up.
        const last = fresh.at(-1)?.id
        const joins = now && last !== undefined && now.some((l) => l.id === last)
        if (!joins) setMore(fresh.length === ACTIVITY_PAGE)
        return joins ? [...fresh, ...now.filter((l) => l.id < last)] : fresh
      })
    }
    void newest()
    const timer = window.setInterval(() => {
      if (!document.hidden) void newest()
    }, EVERY_MS)
    return () => {
      current = false
      window.clearInterval(timer)
    }
  }, [db, venue.id, person])

  const earlier = useCallback(async () => {
    const before = lines?.at(-1)?.id
    if (before === undefined) return
    setBusy(true)
    const answer = await loadActivity(db, venue.id, { person, before })
    setBusy(false)
    setProblem(answer.problem)
    if (!answer.lines) return
    const older = answer.lines
    setMore(older.length === ACTIVITY_PAGE)
    // Only onto the list it was asked for.
    setLines((now) => (now?.at(-1)?.id === before ? [...now, ...older] : now))
  }, [db, venue.id, person, lines])

  // ===== 3. A day at a time, in the venue's own clock =========================
  const dayOf = (when: string | number) =>
    new Date(when).toLocaleDateString('en-GB', {
      timeZone: venue.timezone,
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
  const clock = (iso: string) =>
    new Date(iso).toLocaleTimeString('en-GB', {
      timeZone: venue.timezone,
      hour: '2-digit',
      minute: '2-digit',
    })
  const [now] = useState(() => Date.now())
  const near = new Map([
    [dayOf(now - 86_400_000), 'Yesterday'],
    [dayOf(now), 'Today'],
  ])
  const days: { day: string; lines: ActivityLine[] }[] = []
  for (const line of lines ?? []) {
    const day = dayOf(line.at)
    if (days.at(-1)?.day === day) days.at(-1)!.lines.push(line)
    else days.push({ day, lines: [line] })
  }

  return (
    <section className={styles.panel} aria-labelledby="activity-title">
      <div className={own.logHead}>
        <h2 id="activity-title" className={styles.panelTitle}>
          Activity
        </h2>
        <select
          className={styles.field}
          aria-label="Whose activity"
          value={who}
          onChange={(e) => {
            setLines(null)
            setWho(e.target.value)
          }}
        >
          <option value="">Everybody</option>
          {people.map((m) => (
            <option key={m.user_id} value={m.user_id}>
              {nameOf(m)}
              {m.removed_at ? ' (taken off)' : ''}
            </option>
          ))}
        </select>
      </div>
      {worthSaying(problem, !!lines) && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {!lines && !problem && <p className={styles.quiet}>Loading…</p>}
      {lines?.length === 0 && <p className={styles.quiet}>Nothing yet.</p>}
      {days.map(({ day, lines: those }) => (
        <div key={day}>
          <h3 className={own.logDay}>{near.get(day) ?? day}</h3>
          <ul className={own.lines}>
            {those.map((line) => (
              <li key={line.id} className={own.logLine}>
                <time dateTime={line.at}>{clock(line.at)}</time>
                <span className={own.main}>
                  <span className={own.logWhat}>
                    {activityWords(line, venue.kind, venue.currency)}
                  </span>
                  {line.saved_at && (
                    <span className={own.logWho}>
                      Made {countedWhen(line.saved_at, venue.timezone)}, with no internet
                    </span>
                  )}
                  {!person && <Cut className={own.logWho}>{activityActor(line)}</Cut>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {more && (
        <button type="button" className={own.act} disabled={busy} onClick={() => void earlier()}>
          {busy ? 'Loading…' : 'Show earlier'}
        </button>
      )}
    </section>
  )
}
