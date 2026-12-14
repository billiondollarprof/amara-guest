// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/SectionPick.tsx: pick a dish's section with one tap: the usual ones
 * (Starters, Mains...), the restaurant's own, or Other, typed once.
 *
 * Why: pick, never type (Anthony, 2026-11-26). A section typed with Other
 * becomes a button next time, because it is now on the menu.
 *
 * Never: let a section be blank; the database refuses it too.
 */
'use client'

import { useId, useState } from 'react'
import { sortSections, USUAL_SECTIONS } from '@amara/shared'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  value: string
  known: string[]
  disabled?: boolean
  onChange: (section: string) => void
}

export function SectionPick({ value, known, disabled = false, onChange }: Props) {
  const choices = sortSections([...USUAL_SECTIONS, ...known])
  const labelId = useId()
  const [other, setOther] = useState(value !== '' && !choices.includes(value))
  return (
    <div>
      <span className={styles.label} id={labelId}>
        Section
      </span>
      <div className={styles.choices} role="group" aria-labelledby={labelId}>
        {choices.map((s) => (
          <button
            key={s}
            type="button"
            disabled={disabled}
            aria-pressed={!other && value === s}
            className={`${styles.choice} ${!other && value === s ? styles.choiceOn : ''}`}
            onClick={() => {
              setOther(false)
              onChange(s)
            }}
          >
            {s}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          aria-pressed={other}
          className={`${styles.choice} ${other ? styles.choiceOn : ''}`}
          onClick={() => {
            setOther(true)
            onChange('')
          }}
        >
          Other
        </button>
      </div>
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
