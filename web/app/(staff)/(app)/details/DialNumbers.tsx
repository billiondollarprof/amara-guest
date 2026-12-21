// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/DialNumbers.tsx: the numbers a guest dials from the room phone
 * (0 Front Desk, 1 Room Service...), shown small at the bottom of the TV's
 * welcome. Up to 6.
 *
 * Why: Anthony's TV design shows them (TV-APP.md section 6). Pick, never
 * type: the usual names are in a drop down; only the number is typed.
 *
 * Never: save a row without a number or a name (the database refuses it
 * too: private.dial_numbers_ok).
 */
'use client'

import type { DialNumber } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'

export const USUAL_LINES = [
  'Front Desk',
  'Room Service',
  'Housekeeping',
  'Restaurant',
  'Concierge',
  'Spa',
]
export const MOST_LINES = 6

// The rows as typed, checked: the list to save, or a sentence to show.
export function readyDial(rows: DialNumber[]): DialNumber[] | string {
  const kept = rows
    .map((r) => ({
      number: r.number.replace(/\s/g, ''),
      label: r.label.replace(/\s+/g, ' ').trim(),
    }))
    .filter((r) => r.number || r.label)
  for (const r of kept) {
    if (!/^[0-9*#]{1,8}$/.test(r.number))
      return `Please give ${r.label || 'each line'} a number to dial (digits only).`
    if (!r.label) return `Please give ${r.number} a name, such as Front Desk.`
  }
  return kept
}

type Props = { rows: DialNumber[]; disabled: boolean; onChange: (rows: DialNumber[]) => void }

export function DialNumbers({ rows, disabled, onChange }: Props) {
  const used = new Set(rows.map((r) => r.label))
  const add = (label: string) =>
    onChange([...rows, { number: String(rows.length), label }].slice(0, MOST_LINES))
  const set = (i: number, part: Partial<DialNumber>) =>
    onChange(rows.map((r, j) => (j === i ? { ...r, ...part } : r)))
  return (
    <div role="group" aria-labelledby="dial-title">
      <span className={styles.label} id="dial-title">
        Numbers to dial from the room phone
      </span>
      {rows.map((row, i) => (
        <div key={i} className={styles.dialRow}>
          <input
            className={`${styles.field} ${styles.dialNumber}`}
            aria-label={`Number for ${row.label || 'this line'}`}
            inputMode="tel"
            maxLength={8}
            value={row.number}
            disabled={disabled}
            onChange={(e) => set(i, { number: e.target.value })}
          />
          <input
            className={styles.field}
            aria-label={`Name of line ${i + 1}`}
            maxLength={40}
            value={row.label}
            disabled={disabled}
            onChange={(e) => set(i, { label: e.target.value })}
          />
          {!disabled && (
            <button
              type="button"
              className={styles.link}
              aria-label={`Remove ${row.label || 'this line'}`}
              onClick={() => onChange(rows.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          )}
        </div>
      ))}
      {!disabled && rows.length < MOST_LINES && (
        <select
          className={`${styles.field} ${styles.pickSelect}`}
          aria-label="Add a number"
          value=""
          onChange={(e) => {
            if (e.target.value === '__other') add('')
            else if (e.target.value) add(e.target.value)
          }}
        >
          <option value="">Add a number…</option>
          {USUAL_LINES.filter((l) => !used.has(l)).map((label) => (
            <option key={label} value={label}>
              {label}
            </option>
          ))}
          <option value="__other">Other</option>
        </select>
      )}
    </div>
  )
}
