// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/StaffTab.tsx: who works at the venue (BUILD A.3), the Staff tab of
 * Team. On the team, each by name, email and job; taken off, with Put
 * back. Tapping a person (yourself too, as in Rhema) opens their window:
 * name, job, access ticks, or take them off (not yourself).
 *
 * Why: Rhema's Admin has Staff and Invite tabs (StaffTab.tsx, studied);
 * Anthony, 2026-12-15: "the invite should be done the Rhema way."
 *
 * Never: open the window for someone this person may not change (mayManage; the database refuses it too).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { JOB_WORDS, mayManage, positionLine, type Job } from '@amara/shared'
import { nameOf, restoreMember, type Member } from '@/lib/venues/team'
import type { Venue } from '@/lib/venues/data'
import { useVenue } from '@/lib/venues/context'
import { MemberWindow } from './MemberWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'
import { Cut } from '@/lib/ui/Cut'

type Props = {
  db: SupabaseClient
  venue: Venue
  myJob: Job
  canEdit: boolean
  members: Member[]
  day: (iso: string) => string
  reload: () => Promise<void>
}

export function StaffTab({ db, venue, myJob, canEdit, members, day, reload }: Props) {
  const [open, setOpen] = useState<Member | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const { top } = useVenue()
  // Your own row always opens with admin access; somebody working another job
  // for now is still the admin or manager they are.
  const may = (m: Member) =>
    m.is_me ? canEdit : mayManage(myJob, canEdit, m.home_role ?? m.role, top)

  const onTeam = members.filter((m) => !m.removed_at)
  const takenOff = members.filter((m) => m.removed_at)

  async function putBack(m: Member) {
    setBusy(m.user_id)
    setProblem(null)
    setSaved(null)
    const answer = await restoreMember(db, venue.id, m.user_id)
    // The list first, then the words, so they never show before the change.
    await reload()
    setBusy(null)
    if (answer.problem !== null) setProblem(answer.problem)
    else setSaved(`${nameOf(m)} is back on the team.`)
  }

  return (
    <>
      <section className={styles.panel} aria-labelledby="team-title">
        <h2 id="team-title" className={styles.panelTitle}>
          On the team ({onTeam.length})
        </h2>
        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
        {saved && (
          <p className={styles.saved} role="status">
            {saved}
          </p>
        )}
        <ul className={own.lines}>
          {onTeam.map((m) => {
            const words = (
              <span className={own.main}>
                <Cut className={own.what}>
                  {nameOf(m)}
                  {m.is_me && <span className={own.you}> (you)</span>}
                </Cut>
                <span className={own.meta}>
                  {m.full_name ? `${m.email} · ` : ''}
                  {positionLine(m, venue.kind)} · Joined {day(m.joined_at)}
                </span>
              </span>
            )
            return may(m) ? (
              <li key={m.user_id}>
                <button
                  type="button"
                  className={`${own.line} ${own.open}`}
                  aria-label={`${nameOf(m)}, ${positionLine(m, venue.kind)}. Change or take off`}
                  onClick={() => {
                    setSaved(null)
                    setOpen(m)
                  }}
                >
                  {words}
                  <span className={own.chevron} aria-hidden="true">
                    ›
                  </span>
                </button>
              </li>
            ) : (
              <li key={m.user_id} className={own.line}>
                {words}
              </li>
            )
          })}
        </ul>
        {!canEdit && (
          <p className={styles.quiet}>Someone with admin access invites people and changes jobs.</p>
        )}
      </section>

      {takenOff.length > 0 && (
        <section className={styles.panel} aria-labelledby="off-title">
          <h2 id="off-title" className={styles.panelTitle}>
            Taken off ({takenOff.length})
          </h2>
          <ul className={own.lines}>
            {takenOff.map((m) => (
              <li key={m.user_id} className={own.line}>
                <span className={own.main}>
                  <Cut className={own.what}>{nameOf(m)}</Cut>
                  <span className={own.meta}>
                    {m.full_name ? `${m.email} · ` : ''}Was {JOB_WORDS[m.role].toLowerCase()} ·
                    Taken off {day(m.removed_at!)}
                  </span>
                </span>
                {may(m) && (
                  <button
                    type="button"
                    className={own.act}
                    disabled={busy === m.user_id}
                    onClick={() => void putBack(m)}
                  >
                    Put back
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {open && (
        <MemberWindow
          db={db}
          venueId={venue.id}
          venueName={venue.name}
          myJob={myJob}
          member={open}
          onDone={(said) => {
            setOpen(null)
            setProblem(null)
            void reload().then(() => setSaved(said))
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
