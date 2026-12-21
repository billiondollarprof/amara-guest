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

import { useState } from 'react'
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
  const [other, setOther] = useState(false)
  return (
    <div>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className={`${styles.field} ${styles.pickSelect}`}
        value={usual.includes(value) ? value : 'other'}
        disabled={disabled}
        onChange={(e) => {
          if (e.target.value === 'other') setOther(true)
          else {
            setOther(false)
            onChange(e.target.value)
          }
        }}
      >
        {usual.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
        <option value="other">Other time</option>
      </select>
      {(other || !usual.includes(value)) && (
        <input
          aria-label={`${label}, other time`}
          type="time"
          className={`${styles.field} ${styles.pickOther}`}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  )
}
