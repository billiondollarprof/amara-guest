// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/JobPick.tsx: pick a job with one tap. Shared by the invite form and
 * the person's window; picking a job sets the access ticks underneath
 * (AccessTicks, OPEN.md 45).
 *
 * Why: Rhema's "pick, never type" rule. Eight jobs at most, so buttons (Rhema: up to 8).
 *
 * Never: offer the owner job, or manager or admin to anyone but the top person
 * (shared/access.ts, jobsToGive).
 */
'use client'

import { JOB_WORDS, type Job } from '@amara/shared'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  jobs: Job[]
  job: Job | null
  onJob: (job: Job) => void
}

export function JobPick({ jobs, job, onJob }: Props) {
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
    </>
  )
}
