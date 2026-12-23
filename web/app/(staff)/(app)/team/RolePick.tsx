// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/RolePick.tsx: the Role drop down, on the invite form and in a person's
 * window. Picking a role sets the access underneath (AccessTicks).
 *
 * Why: Anthony, 2026-12-23: the invite in Rhema's shape (InviteTab.tsx,
 * studied), and more than 3 or 4 choices is a drop down.
 *
 * Never: offer manager or admin to anyone but the top person
 * (shared/access.ts, jobsToGive).
 */
'use client'

import { JOB_WORDS, type Job } from '@amara/shared'
import styles from '@/lib/ui/panels.module.css'

type Props = { id: string; jobs: Job[]; job: Job; onJob: (job: Job) => void }

export function RolePick({ id, jobs, job, onJob }: Props) {
  return (
    <div>
      <label className={styles.label} htmlFor={id}>
        Role
      </label>
      <select
        id={id}
        className={styles.field}
        value={job}
        onChange={(e) => onJob(e.target.value as Job)}
      >
        {jobs.map((j) => (
          <option key={j} value={j}>
            {JOB_WORDS[j]}
          </option>
        ))}
      </select>
    </div>
  )
}
