// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/JobPick.tsx: pick a job with one tap, and for a supervisor, whether
 * they have admin access. Shared by the invite and the person's window.
 *
 * Why: Rhema's "pick, never type" rule. Seven jobs at most, so buttons.
 *
 * Never: offer the owner job, or manager to anyone but the owner
 * (shared/access.ts, jobsToGive).
 */
'use client'

import { JOB_WORDS, type Job } from '@amara/shared'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  jobs: Job[]
  job: Job | null
  adminAccess: boolean
  onJob: (job: Job) => void
  onAdminAccess: (on: boolean) => void
}

export function JobPick({ jobs, job, adminAccess, onJob, onAdminAccess }: Props) {
  return (
    <>
      <span className={styles.label} id="job-pick">
        Their job
      </span>
      <div className={styles.choices} role="radiogroup" aria-labelledby="job-pick">
        {jobs.map((j) => (
          <button
            key={j}
            type="button"
            role="radio"
            aria-checked={job === j}
            className={`${styles.choice} ${job === j ? styles.choiceOn : ''}`}
            onClick={() => onJob(j)}
          >
            {JOB_WORDS[j]}
          </button>
        ))}
      </div>
      {job === 'supervisor' && (
        <>
          <span className={styles.label} id="admin-pick">
            What a supervisor may do
          </span>
          <div className={styles.choices} role="radiogroup" aria-labelledby="admin-pick">
            {[false, true].map((on) => (
              <button
                key={String(on)}
                type="button"
                role="radio"
                aria-checked={adminAccess === on}
                className={`${styles.choice} ${adminAccess === on ? styles.choiceOn : ''}`}
                onClick={() => onAdminAccess(on)}
              >
                {on ? 'Admin access' : 'Sees everything, changes nothing'}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}
