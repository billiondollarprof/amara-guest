// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/PositionPick.tsx: a manager's or an admin's title, or a supervisor's areas, under
 * the role (OPEN.md 48). Shared by the invite form and the person's window.
 *
 * Why: Anthony, 2026-12-15, "On the manager design, yes": several managers
 * told apart by a title (General Manager, Night Manager, or typed with
 * Other), and a supervisor for one or more areas, or the whole venue. The
 * title is a drop down and the areas a folded list, by the rule that more
 * than 3 or 4 choices is never a row of buttons.
 *
 * Never: show for any other job (the database refuses a title on any job
 * but manager, and areas on any job but supervisor).
 */
'use client'

import { useId, useState } from 'react'
import {
  ADMIN_TITLES,
  MANAGER_TITLES,
  areaWord,
  areasFor,
  mayHaveTitle,
  toggleArea,
  type Area,
  type Job,
} from '@amara/shared'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'

// No title can be this: it is longer than the 60 letters one may have.
const OTHER = 'other-typed-by-hand-because-none-of-the-usual-titles-in-the-list-fits'

type Props = {
  job: Job
  kind: 'hotel' | 'restaurant'
  title: string
  onTitle: (title: string) => void
  areas: Area[]
  onAreas: (areas: Area[]) => void
}

export function PositionPick({ job, kind, title, onTitle, areas, onAreas }: Props) {
  const id = useId()
  // A title not on the list opens Other, already typed.
  const titles: readonly string[] = job === 'admin' ? ADMIN_TITLES : MANAGER_TITLES
  const [other, setOther] = useState(title !== '' && !titles.includes(title))

  if (mayHaveTitle(job))
    return (
      <div>
        <label className={styles.label} htmlFor={id}>
          Title
        </label>
        <select
          id={id}
          className={styles.field}
          value={other ? OTHER : title}
          onChange={(e) => {
            const next = e.target.value
            setOther(next === OTHER)
            onTitle(next === OTHER ? '' : next)
          }}
        >
          <option value="">{job === 'admin' ? 'Admin' : 'Manager'}, no title</option>
          {titles.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
          <option value={OTHER}>Other</option>
        </select>
        {other && (
          <input
            className={`${styles.field} ${own.typed}`}
            aria-label="The title"
            autoComplete="off"
            autoFocus
            maxLength={60}
            placeholder={job === 'admin' ? 'For example, Chairman' : 'For example, Duty Manager'}
            value={title}
            onChange={(e) => onTitle(e.target.value)}
          />
        )}
      </div>
    )

  if (job === 'supervisor')
    return (
      <details className={`${own.fold} ${own.areas}`}>
        <summary>
          Supervises{' '}
          <span className={own.count}>{areas.map((a) => areaWord(a, kind)).join(', ')}</span>
        </summary>
        <div className={own.areaTicks}>
          {areasFor(kind).map((a) => (
            <label key={a} className={own.tick}>
              <input
                type="checkbox"
                checked={areas.includes(a)}
                onChange={() => onAreas(toggleArea(areas, a))}
              />
              <span>{areaWord(a, kind)}</span>
            </label>
          ))}
        </div>
      </details>
    )

  return null
}
