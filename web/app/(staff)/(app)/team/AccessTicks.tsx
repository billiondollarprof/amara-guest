// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/AccessTicks.tsx: the four access ticks, on the invite form and in a
 * person's window (OPEN.md 45).
 *
 * Why: Rhema's AccessTicks (web/app/admin/_parts/AccessTicks.tsx), studied
 * and matched: picking a job sets the ticks, then an admin may change any
 * one. Better here in two ways: each tick says in plain words what it
 * lets the person do, and the owner, managers and admins show every tick on and
 * fixed, so nobody wonders why a manager's ticks cannot be changed.
 *
 * Never: treat a tick as the access itself. The database stores it and
 * checks it on every read (20261215090000_invite_ticks.sql).
 */
'use client'

import { TICK_WORDS, hasEverything, type Job, type Ticks } from '@amara/shared'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'

type Props = {
  job: Job | null
  value: Ticks
  onChange: (next: Ticks) => void
}

export function AccessTicks({ job, value, onChange }: Props) {
  // The owner, managers and admins always have everything.
  const fixed = job !== null && hasEverything(job)
  return (
    <fieldset className={own.ticks}>
      <legend className={styles.label}>What they can do</legend>
      {fixed && (
        <p className={own.tickNote}>
          {job === 'owner' ? 'The owner' : job === 'admin' ? 'An admin' : 'A manager'} can do
          everything. This cannot change.
        </p>
      )}
      {TICK_WORDS.map(([key, words]) => (
        <label key={key} className={own.tick}>
          <input
            type="checkbox"
            checked={fixed || value[key]}
            disabled={fixed || job === null}
            onChange={(event) => onChange({ ...value, [key]: event.target.checked })}
          />
          <span>{words}</span>
        </label>
      ))}
    </fieldset>
  )
}
