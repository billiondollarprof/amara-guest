// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/MemberWindow.tsx: one person on the team. Change their name, their
 * job, a manager's title or a supervisor's areas (OPEN.md 48), and their
 * access ticks (OPEN.md 45), or take them off the team (BUILD A.3).
 *
 * Why: Anthony, 2026-12-15: admin access removes, and the records stay so
 * an admin still sees everything. Taking someone off asks first, in this
 * floating window (Rhema's rule, 2026-12-02), and says what happens.
 *
 * Never: delete the person; offer to take yourself off (the database
 * refuses it too), or let the last admin lose admin access.
 */
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  JOB_WORDS,
  areaTicks,
  jobTicks,
  jobsForMe,
  jobsToGive,
  positionLine,
  tidyTitle,
  type Area,
  type Job,
  type Ticks,
  mayHaveTitle,
} from '@amara/shared'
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
import { PositionPick } from './PositionPick'
import { RolePick } from './RolePick'
import { PinWindow } from '@/lib/ui/PinWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'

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
  const { top, venue, reload } = useVenue()
  // Once an admin, only another admin takes it off (Anthony, 2026-12-23).
  const ownAdmin = member.is_me && member.admin_access
  const [name, setName] = useState(member.full_name ?? '')
  const [job, setJob] = useState<Job>(member.role)
  const [ticks, setTicks] = useState<Ticks>(ticksOf(member))
  const [title, setTitle] = useState(member.title ?? '')
  const [areas, setAreas] = useState<Area[]>(member.areas ?? [])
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
    (tidyTitle(title) ?? '') === (member.title ?? '') &&
    areas.join() === (member.areas ?? []).join() &&
    (Object.keys(ticks) as (keyof Ticks)[]).every((k) => ticks[k] === before[k])

  function pickJob(next: Job) {
    setJob(next)
    setTicks({ ...jobTicks(next), admin: ownAdmin || jobTicks(next).admin })
    setTitle(next === member.role ? (member.title ?? '') : '')
    setAreas(next === member.role ? (member.areas ?? []) : next === 'supervisor' ? ['whole'] : [])
  }

  // The areas set where the ticks start; admin stays as it was.
  function pickAreas(next: Area[]) {
    setAreas(next)
    setTicks((now) => ({ ...areaTicks(next), admin: now.admin }))
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (unchanged) return onClose()
    // A name may stay empty (people from before names); a typed one is checked.
    if (name.trim() && !tidyName(name)) return setProblem('Please type their full name.')
    const tidyT = tidyTitle(title)
    if (mayHaveTitle(job) && tidyT !== null && tidyT.length < 2)
      return setProblem('Please type the title, or pick one.')
    setBusy(true)
    setProblem(null)
    const answer = await changeMember(db, venueId, member.user_id, {
      fullName: tidyName(name) ?? '',
      role: job,
      ticks,
      title: tidyT,
      areas,
    })
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    // Your own new job changes your own screens at once.
    if (member.is_me) await reload()
    const who = tidyName(name) ?? nameOf(member)
    const line = positionLine(
      { role: job, admin_access: ticks.admin, title: tidyT, areas },
      venue.kind,
    )
    // A title stays as typed; a job reads in the sentence: "is front desk".
    const said = mayHaveTitle(job) && tidyT ? line : line.charAt(0).toLowerCase() + line.slice(1)
    onDone(`Saved. ${who} is ${said}.`)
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
          <RolePick
            id="member-role"
            jobs={
              member.is_me ? jobsForMe(member.role, top, member.home_role) : jobsToGive(myJob, top)
            }
            job={job}
            onJob={pickJob}
          />
          {ownAdmin && job !== 'admin' && job !== 'manager' && job !== member.role && (
            <p className={own.tickNote}>
              You get the {JOB_WORDS[job].toLowerCase()} screens and keep Admin. Switch back here
              any time.
            </p>
          )}
          <PositionPick
            key={job}
            job={job}
            kind={venue.kind}
            title={title}
            onTitle={(next) => {
              setTitle(next)
              setProblem(null)
            }}
            areas={areas}
            onAreas={pickAreas}
          />
          <AccessTicks job={job} value={ticks} onChange={setTicks} ownAdmin={ownAdmin} open />
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          <div className={styles.windowActions}>
            <button type="button" className={styles.link} onClick={onClose}>
              Close
            </button>
            <button type="submit" className={styles.primary} disabled={busy || unchanged}>
              Save
            </button>
          </div>
        </form>
        <Link className={own.seeLog} href={`/admin/?tab=activity&who=${member.user_id}`}>
          {member.is_me ? 'See what you did' : 'See what they did'}
        </Link>
        {!member.is_me && (
          <button type="button" className={own.takeOff} onClick={() => setConfirming(true)}>
            Take off the team
          </button>
        )}
        {confirming && (
          <PinWindow
            title={`Take ${nameOf(member)} off the team?`}
            why={`They lose access to ${venueName} at once, on every phone. You can put them back under Taken off.`}
            action="Take them off"
            doing="Taking off…"
            danger
            run={async (pin) => (await removeMember(db, venueId, member.user_id, pin)).problem}
            onDone={() => {
              setConfirming(false)
              onDone(`${nameOf(member)} is off the team. Put back is under Taken off.`)
            }}
            onCancel={() => setConfirming(false)}
          />
        )}
      </div>
    </div>
  )
}
