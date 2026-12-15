// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/InviteForm.tsx: invite a new team member, the Rhema way (OPEN.md
 * 45): full name, email, job, then the access ticks the job sets.
 *
 * Why: Anthony, 2026-12-15: "the invite should be done the Rhema way."
 * Studied: Rhema web/app/admin/_parts/InviteTab.tsx (the form, and the
 * "revoked before" reminder, request 310). Matched, and better: the job is
 * one tap instead of a drop down, and inviting someone taken off before
 * says when and as what, then lets the admin keep the old job or use the
 * new one, in a floating window.
 *
 * Until Amara Guest sends its own email (RESEND key and the domain), the
 * admin tells the person; the Invitations list has Copy link for that.
 *
 * A manager gets a title and a supervisor areas (PositionPick, OPEN.md 48).
 * While the venue has no owner, anyone with admin access may invite one
 * (Anthony, 2026-12-15: "Someone who has admin can invite the owner").
 *
 * Never: send twice for one tap (the button waits); offer a job this
 * person may not give (JobPick); offer the owner while there is one.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  JOB_WORDS,
  areaTicks,
  jobTicks,
  jobsToGive,
  tidyTitle,
  type Area,
  type Job,
  type Ticks,
} from '@amara/shared'
import { invite, nameOf, tidyEmail, tidyName, type Member } from '@/lib/venues/team'
import { useVenue } from '@/lib/venues/context'
import { AccessTicks } from './AccessTicks'
import { JobPick } from './JobPick'
import { PositionPick } from './PositionPick'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  myJob: Job
  // Everybody, taken off too: inviting someone taken off before reminds.
  members: Member[]
  // True while the venue has no owner and no owner invite waits.
  ownerOpen: boolean
  day: (iso: string) => string
  onInvited: (email: string) => void
}

const NO_TICKS: Ticks = { desk: false, guests: false, all: false, admin: false }

export function InviteForm({ db, venueId, myJob, members, ownerOpen, day, onInvited }: Props) {
  const { top, venue } = useVenue()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [job, setJob] = useState<Job | null>(null)
  const [ticks, setTicks] = useState<Ticks>(NO_TICKS)
  const [title, setTitle] = useState('')
  const [areas, setAreas] = useState<Area[]>([])
  const [before, setBefore] = useState<Member | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  function pickJob(next: Job) {
    setJob(next)
    setTicks(jobTicks(next))
    setTitle('')
    // A supervisor starts as one for the whole venue, as before areas.
    setAreas(next === 'supervisor' ? ['whole'] : [])
    // A warning about the job goes once one is picked.
    setProblem((now) => (now === 'Please pick their job.' ? null : now))
  }

  // The areas set where the ticks start; admin stays as it was.
  function pickAreas(next: Area[]) {
    setAreas(next)
    setTicks((now) => ({ ...areaTicks(next), admin: now.admin }))
  }

  // ===== 1. Check, then ask about someone taken off before =================
  function trySend(event: React.FormEvent) {
    event.preventDefault()
    const fullName = tidyName(name)
    const tidy = tidyEmail(email)
    if (!fullName) return setProblem('Please type their full name.')
    if (!tidy) return setProblem('Please check the email address.')
    if (!job) return setProblem('Please pick their job.')
    const tidyT = tidyTitle(title)
    if (job === 'manager' && tidyT !== null && tidyT.length < 2)
      return setProblem('Please type the title, or pick one.')
    setProblem(null)
    const old = members.find((m) => m.removed_at && m.email.toLowerCase() === tidy)
    if (old) return setBefore(old)
    void send(fullName, tidy, job, ticks, tidyT, areas)
  }

  // ===== 2. Send ============================================================
  async function send(
    fullName: string,
    tidy: string,
    useJob: Job,
    useTicks: Ticks,
    useTitle: string | null,
    useAreas: Area[],
  ) {
    setBefore(null)
    setBusy(true)
    setProblem(null)
    const answer = await invite(db, venueId, {
      email: tidy,
      fullName,
      role: useJob,
      ticks: useTicks,
      title: useTitle,
      areas: useAreas,
    })
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    setName('')
    setEmail('')
    setJob(null)
    setTicks(NO_TICKS)
    setTitle('')
    setAreas([])
    onInvited(tidy)
  }

  return (
    <section className={styles.panel} aria-labelledby="invite-title">
      <form onSubmit={trySend} noValidate>
        <h2 id="invite-title" className={styles.panelTitle}>
          Invite a new team member
        </h2>
        <p className={own.sub}>They sign in with a code sent to this email.</p>
        <div className={own.pair}>
          <div>
            <label className={styles.label} htmlFor="invite-name">
              Full name
            </label>
            <input
              id="invite-name"
              className={styles.field}
              autoComplete="off"
              maxLength={80}
              placeholder="For example, Chioma Eze"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className={styles.label} htmlFor="invite-email">
              Email
            </label>
            <input
              id="invite-email"
              className={styles.field}
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={254}
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </div>
        {job === 'owner' ? (
          <>
            <JobPick jobs={['owner']} job={job} onJob={pickJob} />
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                setJob(null)
                setTicks(NO_TICKS)
              }}
            >
              Pick another job
            </button>
          </>
        ) : (
          <>
            {ownerOpen && (
              <p className={own.ownerNote}>
                Nobody is the owner on the team yet.{' '}
                <button type="button" className={styles.link} onClick={() => pickJob('owner')}>
                  Invite the owner
                </button>
              </p>
            )}
            <JobPick jobs={jobsToGive(myJob, top)} job={job} onJob={pickJob} />
          </>
        )}
        <PositionPick
          key={job ?? 'none'}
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
        <AccessTicks job={job} value={ticks} onChange={setTicks} />
        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
        <button type="submit" className={styles.primary} disabled={busy}>
          {busy ? 'Sending…' : 'Send invitation'}
        </button>
      </form>

      {before && job && (
        <TakenOffBefore
          person={before}
          day={day}
          job={job}
          onCancel={() => setBefore(null)}
          onNew={() =>
            void send(tidyName(name)!, tidyEmail(email)!, job, ticks, tidyTitle(title), areas)
          }
          onOld={() =>
            void send(
              tidyName(name)!,
              tidyEmail(email)!,
              before.role,
              {
                desk: before.can_desk,
                guests: before.can_guests,
                all: before.can_all,
                admin: before.admin_access,
              },
              before.title,
              before.areas,
            )
          }
        />
      )}
    </section>
  )
}

// ===== 3. "Taken off before" (Rhema's request 310, studied) ==================
// Same job as before: Invite again. A different one: keep the old job and
// ticks, or use the new ones. Cancel sends nothing.
function TakenOffBefore({
  person,
  day,
  job,
  onCancel,
  onNew,
  onOld,
}: {
  person: Member
  day: (iso: string) => string
  job: Job
  onCancel: () => void
  onNew: () => void
  onOld: () => void
}) {
  const same = person.role === job
  return (
    <div className={styles.backdrop} onClick={onCancel}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="before-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="before-title" className={styles.panelTitle}>
          This person was taken off before
        </h2>
        <p className={styles.lead}>
          {nameOf(person)} was taken off the team on {day(person.removed_at!)}. Last time they were{' '}
          {JOB_WORDS[person.role].toLowerCase()}.{' '}
          {same ? 'Invite them again?' : 'Keep that job, or use the new one?'}
        </p>
        <div className={styles.windowActions}>
          <button type="button" className={styles.link} onClick={onCancel}>
            Cancel
          </button>
          {same ? (
            <button type="button" className={styles.primary} onClick={onNew}>
              Invite again
            </button>
          ) : (
            <>
              <button type="button" className={own.act} onClick={onNew}>
                Use {JOB_WORDS[job].toLowerCase()}
              </button>
              <button type="button" className={styles.primary} onClick={onOld}>
                Keep {JOB_WORDS[person.role].toLowerCase()}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
