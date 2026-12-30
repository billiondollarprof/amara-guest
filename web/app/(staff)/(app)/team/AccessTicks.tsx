// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/AccessTicks.tsx: the folded Access list, on the invite form and in a
 * person's window (OPEN.md 45).
 *
 * Why: Rhema's AccessTicks (web/app/admin/_parts/AccessTicks.tsx), studied
 * and matched (Anthony, 2026-12-23): the role sets the ticks, then open
 * Access and add or take away. An admin or a manager always has everything,
 * so they get one line instead of ticks nobody can press. Your own admin
 * access is locked: "It will only take another admin to remove you".
 *
 * Never: treat a tick as the access itself. The database stores it and
 * checks it on every read (20261215090000_invite_ticks.sql).
 */
'use client'

import { JOB_WORDS, TICK_WORDS, hasEverything, type Job, type Ticks } from '@amara/shared'
import own from './team.module.css'

type Props = {
  job: Job
  value: Ticks
  onChange: (next: Ticks) => void
  // Your own admin access: shown, on, and not yours to take off.
  ownAdmin?: boolean
  // Open from the start when changing a person, folded on the invite form.
  open?: boolean
}

export function AccessTicks({ job, value, onChange, ownAdmin = false, open = false }: Props) {
  if (hasEverything(job))
    return (
      <p className={own.everything}>
        {job === 'admin' ? 'An' : 'A'} {JOB_WORDS[job].toLowerCase()} can do everything.
      </p>
    )
  // Admin access brings the others with it (shared/access.ts), so they
  // show on; what was ticked before comes back if Admin is taken off.
  const admin = ownAdmin || value.admin
  const on = admin ? TICK_WORDS.length : TICK_WORDS.filter(([key]) => value[key]).length
  return (
    <details className={own.fold} open={open}>
      <summary>
        Access{' '}
        <span className={own.count}>
          {on} of {TICK_WORDS.length} on
        </span>
      </summary>
      {TICK_WORDS.map(([key, words]) => {
        const mine = ownAdmin && key === 'admin'
        const locked = mine || (admin && key !== 'admin')
        return (
          <label key={key} className={own.tick}>
            <input
              type="checkbox"
              checked={locked || value[key]}
              disabled={locked}
              onChange={(event) => onChange({ ...value, [key]: event.target.checked })}
            />
            <span>
              {words}
              {mine && <small>Yours. Only another admin can take this off.</small>}
            </span>
          </label>
        )
      })}
    </details>
  )
}
