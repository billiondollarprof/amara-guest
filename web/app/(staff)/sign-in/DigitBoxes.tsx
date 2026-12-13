// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * DigitBoxes.tsx: a row of boxes for a code or a PIN.
 *
 * Why: one real input sits over the boxes, so phones offer the number pad,
 * the code can be pasted or filled from the email, and screen readers read
 * one plain field. The boxes only draw what is typed.
 *
 * Never: show a PIN's digits. A PIN shows dots.
 */
'use client'

import { digitsOnly } from '@amara/shared'
import styles from './sign-in.module.css'

type Props = {
  length: number
  value: string
  onChange: (value: string) => void
  label: string
  secret?: boolean
  autoFocus?: boolean
  disabled?: boolean
}

export function DigitBoxes({ length, value, onChange, label, secret, autoFocus, disabled }: Props) {
  const boxes = Array.from({ length }, (_, i) => value[i] ?? '')
  return (
    <div className={styles.digits}>
      <input
        className={styles.digitsInput}
        aria-label={label}
        inputMode="numeric"
        autoComplete={secret ? 'off' : 'one-time-code'}
        pattern="[0-9]*"
        maxLength={length}
        value={value}
        autoFocus={autoFocus}
        disabled={disabled}
        onChange={(e) => onChange(digitsOnly(e.target.value, length))}
      />
      {boxes.map((digit, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`${styles.box} ${i === value.length ? styles.boxNext : ''}`}
        >
          {digit ? (secret ? '•' : digit) : ''}
        </span>
      ))}
    </div>
  )
}
