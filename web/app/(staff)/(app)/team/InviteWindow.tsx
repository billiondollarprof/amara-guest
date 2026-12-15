// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/InviteWindow.tsx: invite someone. Their email and their job, then
 * Invite (BUILD A.2).
 *
 * Why: Anthony, 2026-12-15: an admin types the person's email and picks
 * the job; they sign in with the email code and they are in. Email is who
 * they are.
 *
 * Never: send twice for one tap (the button waits); offer a job this
 * person may not give (JobPick).
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { jobsToGive, type Job } from '@amara/shared'
import { invite, tidyEmail } from '@/lib/venues/team'
import { JobPick } from './JobPick'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  myJob: Job
  onInvited: (email: string, job: Job, adminAccess: boolean) => void
  onClose: () => void
}

export function InviteWindow({ db, venueId, myJob, onInvited, onClose }: Props) {
  const [email, setEmail] = useState('')
  const [job, setJob] = useState<Job | null>(null)
  const [adminAccess, setAdminAccess] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  async function send(event: React.FormEvent) {
    event.preventDefault()
    const tidy = tidyEmail(email)
    if (!tidy) return setProblem('Please check the email address.')
    if (!job) return setProblem('Please pick their job.')
    setBusy(true)
    setProblem(null)
    const admin = job === 'supervisor' && adminAccess
    const answer = await invite(db, venueId, tidy, job, admin)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onInvited(tidy, job, admin)
  }

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-title"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={send} noValidate>
          <h2 id="invite-title" className={styles.panelTitle}>
            Invite someone
          </h2>
          <label className={styles.label} htmlFor="invite-email">
            Their email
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
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoFocus
          />
          <JobPick
            jobs={jobsToGive(myJob)}
            job={job}
            adminAccess={adminAccess}
            onJob={setJob}
            onAdminAccess={setAdminAccess}
          />
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          <div className={styles.windowActions}>
            <button type="button" className={styles.link} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className={styles.primary} disabled={busy}>
              {busy ? 'Inviting…' : 'Invite'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
