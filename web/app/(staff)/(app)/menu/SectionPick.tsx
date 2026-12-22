// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/SectionPick.tsx: pick a dish's section from a drop down: the usual ones
 * (Starters, Mains...), the restaurant's own, or Other, typed once.
 *
 * Why: pick, never type (Anthony, 2026-11-26). A section typed with Other
 * is in the list next time, because it is now on the menu. A drop down, by
 * his look rule: more than 3 or 4 choices is a list (2026-12-22).
 *
 * Never: let a section be blank; the database refuses it too.
 */
'use client'

import { useId, useState } from 'react'
import { sortSections, USUAL_SECTIONS } from '@amara/shared'
import styles from '@/lib/ui/panels.module.css'

// No section can be this: it is longer than the 40 letters one may have.
const OTHER = 'other-typed-by-hand-because-none-of-the-list-fits'

type Props = {
  value: string
  known: string[]
  disabled?: boolean
  onChange: (section: string) => void
}

export function SectionPick({ value, known, disabled = false, onChange }: Props) {
  const choices = sortSections([...USUAL_SECTIONS, ...known])
  const id = useId()
  const [other, setOther] = useState(value !== '' && !choices.includes(value))
  return (
    <div>
      <label className={styles.label} htmlFor={id}>
        Section
      </label>
      <select
        id={id}
        className={styles.field}
        disabled={disabled}
        value={other ? OTHER : value}
        onChange={(e) => {
          const next = e.target.value
          setOther(next === OTHER)
          onChange(next === OTHER ? '' : next)
        }}
      >
        <option value="" disabled>
          Pick one
        </option>
        {choices.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
        <option value={OTHER}>Other</option>
      </select>
      {other && (
        <input
          className={styles.field}
          aria-label="Section name"
          placeholder="Pastries, Cocktails, Wine"
          maxLength={40}
          value={value}
          disabled={disabled}
          autoFocus
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  )
}
