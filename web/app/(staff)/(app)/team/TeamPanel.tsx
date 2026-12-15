// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/TeamPanel.tsx: who works at the venue (BUILD A.2, A.3). Three
 * groups: on the team, invited and waiting, taken off. Admin access
 * invites, changes a job, takes someone off and puts them back; a plain
 * supervisor sees the list and changes nothing.
 *
 * Until Amara Guest sends its own email (RESEND key and the domain), the
 * admin tells the person; "Copy a message" writes it for them.
 *
 * Never: open the window for the owner or for yourself; show this list to
 * a job that does not see everything (the database refuses it too).
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { JOB_WORDS, jobLine, mayManage, type Job } from '@amara/shared'
import {
  cancelInvite,
  INVITE_DAYS,
  listInvites,
  listTeam,
  restoreMember,
  type Invite,
  type Member,
} from '@/lib/venues/team'
import type { Venue } from '@/lib/venues/data'
import { InviteWindow } from './InviteWindow'
import { MemberWindow } from './MemberWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  myJob: Job
  adminAccess: boolean
  canEdit: boolean
}

type Told = { email: string; job: Job; adminAccess: boolean }

export function TeamPanel({ db, venue, myJob, adminAccess, canEdit }: Props) {
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [inviting, setInviting] = useState(false)
  const [open, setOpen] = useState<Member | null>(null)
  const [told, setTold] = useState<Told | null>(null)
  const [copied, setCopied] = useState(false)

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([listTeam(db, venue.id), listInvites(db, venue.id)])
    const wrong = m.problem ?? i.problem
    if (wrong) return setProblem(wrong)
    setMembers(m.data ?? [])
    setInvites(i.data ?? [])
    setLoaded(true)
  }, [db, venue.id])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const day = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', {
      timeZone: venue.timezone,
      day: 'numeric',
      month: 'short',
    })
  const may = (job: Job) => mayManage(myJob, adminAccess, job)
  const signInAt = typeof location === 'undefined' ? '' : `${location.origin}/sign-in/`

  // ===== Changes ============================================================
  async function act(key: string, run: () => Promise<{ problem: string | null }>, said: string) {
    setBusy(key)
    setProblem(null)
    setSaved(null)
    const answer = await run()
    // The list first, then the words, so they never show before the change.
    await load()
    setBusy(null)
    if (answer.problem !== null) setProblem(answer.problem)
    else setSaved(said)
  }

  function invited(email: string, job: Job, admin: boolean) {
    setInviting(false)
    setSaved(null)
    setCopied(false)
    setTold({ email, job, adminAccess: admin })
    void load()
  }

  async function copyMessage(t: Told) {
    const text =
      `Hello. You have been invited to join ${venue.name} on Amara Guest, as ` +
      `${jobLine(t.job, t.adminAccess).toLowerCase()}. Sign in at ${signInAt} with ` +
      `${t.email}. A 6 digit code comes to that email. Then you choose a PIN, and you are in.`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setProblem('This phone would not copy. Please tell them the steps above.')
    }
  }

  if (problem && !loaded)
    return (
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    )
  if (!loaded) return <p className={styles.quiet}>Loading the team…</p>

  const onTeam = members.filter((m) => !m.removed_at)
  const takenOff = members.filter((m) => m.removed_at)

  return (
    <>
      <section className={styles.panel} aria-labelledby="team-title">
        <div className={own.head}>
          <h2 id="team-title" className={styles.panelTitle}>
            On the team ({onTeam.length})
          </h2>
          {canEdit && (
            <button type="button" className={styles.primary} onClick={() => setInviting(true)}>
              Invite someone
            </button>
          )}
        </div>
        {told && (
          <div className={own.tell} role="status">
            <p>
              {told.email} is invited as {jobLine(told.job, told.adminAccess).toLowerCase()}. Please
              let them know: they sign in at {signInAt} with this email, and they join {venue.name}{' '}
              straight away.
            </p>
            <button type="button" className={styles.link} onClick={() => void copyMessage(told)}>
              {copied ? 'Copied. Paste it in a message to them.' : 'Copy a message for them'}
            </button>
          </div>
        )}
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
                <span className={own.what}>
                  {m.email}
                  {m.is_me && <span className={own.you}> (you)</span>}
                </span>
                <span className={own.meta}>
                  {jobLine(m.role, m.admin_access)} · Joined {day(m.joined_at)}
                </span>
              </span>
            )
            return !m.is_me && may(m.role) ? (
              <li key={m.user_id}>
                <button
                  type="button"
                  className={`${own.line} ${own.open}`}
                  aria-label={`${m.email}, ${jobLine(m.role, m.admin_access)}. Change job or take off`}
                  onClick={() => setOpen(m)}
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
          <p className={styles.quiet}>
            The owner, a manager or a supervisor with admin access invites people and changes jobs.
          </p>
        )}
      </section>

      {invites.length > 0 && (
        <section className={styles.panel} aria-labelledby="invites-title">
          <h2 id="invites-title" className={styles.panelTitle}>
            Invited, waiting ({invites.length})
          </h2>
          <ul className={own.lines}>
            {invites.map((i) => (
              <li key={i.id} className={own.line}>
                <span className={own.main}>
                  <span className={own.what}>{i.email}</span>
                  <span className={own.meta}>
                    {jobLine(i.role, i.admin_access)} · Invited {day(i.invited_at)}, waits{' '}
                    {INVITE_DAYS} days
                  </span>
                </span>
                {may(i.role) && (
                  <button
                    type="button"
                    className={own.act}
                    disabled={busy === i.id}
                    onClick={() =>
                      void act(
                        i.id,
                        () => cancelInvite(db, i.id),
                        `The invite for ${i.email} is taken back.`,
                      )
                    }
                  >
                    Take back
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {takenOff.length > 0 && (
        <section className={styles.panel} aria-labelledby="off-title">
          <h2 id="off-title" className={styles.panelTitle}>
            Taken off ({takenOff.length})
          </h2>
          <ul className={own.lines}>
            {takenOff.map((m) => (
              <li key={m.user_id} className={own.line}>
                <span className={own.main}>
                  <span className={own.what}>{m.email}</span>
                  <span className={own.meta}>
                    Was {JOB_WORDS[m.role].toLowerCase()} · Taken off {day(m.removed_at!)}
                  </span>
                </span>
                {may(m.role) && (
                  <button
                    type="button"
                    className={own.act}
                    disabled={busy === m.user_id}
                    onClick={() =>
                      void act(
                        m.user_id,
                        () => restoreMember(db, venue.id, m.user_id),
                        `${m.email} is back on the team.`,
                      )
                    }
                  >
                    Put back
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {inviting && (
        <InviteWindow
          db={db}
          venueId={venue.id}
          myJob={myJob}
          onInvited={invited}
          onClose={() => setInviting(false)}
        />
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
            setTold(null)
            setProblem(null)
            void load().then(() => setSaved(said))
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
