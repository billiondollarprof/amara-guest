// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/MemberWindow.tsx: one person on the team. Change their name, their
 * job and their access ticks (OPEN.md 45), or take them off the team
 * (BUILD A.3).
 *
 * Why: Anthony, 2026-12-15: admin access removes, and the records stay so
 * the owner still sees everything. Taking someone off asks first, in this
 * floating window (Rhema's rule, 2026-12-02), and says what happens.
 *
 * Never: delete the person; offer this window for the owner or for
 * yourself (TeamPanel does not open it, and the database refuses).
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { jobLine, jobTicks, jobsToGive, type Job, type Ticks } from '@amara/shared'
import {
  changeMember,
  nameOf,
  removeMember,
  ticksOf,
  tidyName,
  type Member,
} from '@/lib/venues/team'
import { useVenue } from '@/lib/venues/context'
import { AccessTicks } from './AccessTicks'
import { JobPick } from './JobPick'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  venueName: string
  myJob: Job
  member: Member
  onDone: (said: string) => void
  onClose: () => void
}

export function MemberWindow({ db, venueId, venueName, myJob, member, onDone, onClose }: Props) {
  const { top } = useVenue()
  const [name, setName] = useState(member.full_name ?? '')
  const [job, setJob] = useState<Job>(member.role)
  const [ticks, setTicks] = useState<Ticks>(ticksOf(member))
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const before = ticksOf(member)
  const unchanged =
    name.trim() === (member.full_name ?? '').trim() &&
    job === member.role &&
    (Object.keys(ticks) as (keyof Ticks)[]).every((k) => ticks[k] === before[k])

  function pickJob(next: Job) {
    setJob(next)
    setTicks(jobTicks(next))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (unchanged) return onClose()
    // A name may stay empty (people from before names); a typed one is checked.
    if (name.trim() && !tidyName(name)) return setProblem('Please type their full name.')
    setBusy(true)
    setProblem(null)
    const answer = await changeMember(db, venueId, member.user_id, {
      fullName: tidyName(name) ?? '',
      role: job,
      ticks,
    })
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    const who = tidyName(name) ?? nameOf(member)
    onDone(`Saved. ${who} is ${jobLine(job, ticks.admin).toLowerCase()}.`)
  }

  async function takeOff() {
    setBusy(true)
    setProblem(null)
    const answer = await removeMember(db, venueId, member.user_id)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onDone(`${nameOf(member)} is off the team. Put back is under Taken off.`)
  }

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-title"
        onClick={(e) => e.stopPropagation()}
      >
        {confirming ? (
          <>
            <h2 id="member-title" className={styles.panelTitle}>
              Take {nameOf(member)} off the team?
            </h2>
            <p className={styles.lead}>
              They lose access to {venueName} straight away, on every phone they use. Everything
              they did stays on record, and you can put them back at any time.
            </p>
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            <div className={styles.windowActions}>
              <button type="button" className={styles.link} onClick={() => setConfirming(false)}>
                Keep them
              </button>
              <button
                type="button"
                className={styles.primary}
                disabled={busy}
                onClick={() => void takeOff()}
              >
                Take them off
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={save} noValidate>
            <h2 id="member-title" className={styles.panelTitle}>
              {nameOf(member)}
            </h2>
            {member.full_name && <p className={styles.quiet}>{member.email}</p>}
            <label className={styles.label} htmlFor="member-name">
              Full name
            </label>
            <input
              id="member-name"
              className={styles.field}
              autoComplete="off"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <JobPick jobs={jobsToGive(myJob, top)} job={job} onJob={pickJob} />
            <AccessTicks job={job} value={ticks} onChange={setTicks} />
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            <div className={styles.windowActions}>
              <button type="button" className={styles.link} onClick={() => setConfirming(true)}>
                Take off the team
              </button>
              <button type="button" className={styles.link} onClick={onClose}>
                Close
              </button>
              <button type="submit" className={styles.primary} disabled={busy || unchanged}>
                Save
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
