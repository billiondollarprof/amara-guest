// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/PositionPick.tsx: a manager's title, or a supervisor's areas, under
 * the job (OPEN.md 48). Shared by the invite form and the person's window.
 *
 * Why: Anthony, 2026-12-15, "On the manager design, yes": several managers
 * told apart by a title (General Manager, Night Manager, or typed with
 * Other), and a supervisor for one or more areas (Kitchen, Bar...), or the
 * whole venue. Rhema's "pick, never type": one tap each, Other to type.
 *
 * Never: show for any other job (the database refuses a title on any job
 * but manager, and areas on any job but supervisor).
 */
'use client'

import { useState } from 'react'
import { MANAGER_TITLES, areaWord, areasFor, toggleArea, type Area, type Job } from '@amara/shared'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  job: Job | null
  kind: 'hotel' | 'restaurant'
  title: string
  onTitle: (title: string) => void
  areas: Area[]
  onAreas: (areas: Area[]) => void
}

const choice = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

export function PositionPick({ job, kind, title, onTitle, areas, onAreas }: Props) {
  // A title not on the list opens Other, already typed.
  const listed = (MANAGER_TITLES as readonly string[]).includes(title)
  const [other, setOther] = useState(title !== '' && !listed)

  if (job === 'manager')
    return (
      <>
        <span className={styles.label} id="title-pick">
          Their title (optional)
        </span>
        <div className={styles.choices} role="radiogroup" aria-labelledby="title-pick">
          {MANAGER_TITLES.map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={!other && title === t}
              className={choice(!other && title === t)}
              onClick={() => {
                setOther(false)
                // Tapping the picked title again takes it off.
                onTitle(title === t ? '' : t)
              }}
            >
              {t}
            </button>
          ))}
          <button
            type="button"
            role="radio"
            aria-checked={other}
            className={choice(other)}
            onClick={() => {
              setOther(true)
              if (listed) onTitle('')
            }}
          >
            Other
          </button>
        </div>
        {other && (
          <>
            <label className={styles.label} htmlFor="title-typed">
              The title
            </label>
            <input
              id="title-typed"
              className={styles.field}
              autoComplete="off"
              maxLength={60}
              placeholder="For example, Manager 2 or Duty Manager"
              value={title}
              onChange={(e) => onTitle(e.target.value)}
            />
          </>
        )}
      </>
    )

  if (job === 'supervisor')
    return (
      <>
        <span className={styles.label} id="area-pick">
          Where they supervise
        </span>
        <div className={styles.choices} role="group" aria-labelledby="area-pick">
          {areasFor(kind).map((a) => (
            <button
              key={a}
              type="button"
              aria-pressed={areas.includes(a)}
              className={choice(areas.includes(a))}
              onClick={() => onAreas(toggleArea(areas, a))}
            >
              {areaWord(a, kind)}
            </button>
          ))}
        </div>
      </>
    )

  return null
}
