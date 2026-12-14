// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * TimePick.tsx: one time, picked from the usual ones with one tap, or typed
 * in the time box beside them.
 *
 * Why: Rhema's "pick, never type" (2026-11-26). Details and the check in
 * window both use it, so it looks and works the same in both.
 *
 * Never: show a usual time as picked when the box holds another.
 */
'use client'

import styles from '@/lib/ui/panels.module.css'

export function TimePick({
  id,
  label,
  value,
  usual,
  disabled,
  onChange,
}: {
  id: string
  label: string
  value: string
  usual: string[]
  disabled: boolean
  onChange: (v: string) => void
}) {
  return (
    <div>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <div className={styles.choices}>
        {usual.map((t) => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            aria-pressed={value === t}
            className={`${styles.choice} ${value === t ? styles.choiceOn : ''}`}
            onClick={() => onChange(t)}
          >
            {t}
          </button>
        ))}
        <input
          id={id}
          type="time"
          className={`${styles.field} ${styles.floorField}`}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </div>
  )
}
