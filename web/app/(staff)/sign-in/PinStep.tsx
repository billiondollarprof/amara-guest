// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * PinStep.tsx: choose a PIN (typed twice), or type it to unlock.
 *
 * Why: after the email code, a 4 digit PIN opens the app on this device,
 * so the front desk is not waiting for emails all day. The database checks
 * the PIN and locks it after 5 wrong tries.
 */
'use client'

import { useState } from 'react'
import { PIN_LENGTH } from '@/lib/auth/config'
import { useAuth } from '@/lib/auth/session'
import { DigitBoxes } from '@/lib/ui/DigitBoxes'
import styles from './sign-in.module.css'

// ===== 1. Choose a PIN ========================================================
export function ChoosePin() {
  const { setPin, signOut } = useAuth()
  const [first, setFirst] = useState<string | null>(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function typed(next: string) {
    setValue(next)
    if (next.length < PIN_LENGTH) return
    if (first === null) {
      setFirst(next)
      setValue('')
      setProblem(null)
      return
    }
    if (next !== first) {
      setFirst(null)
      setValue('')
      setProblem('The two PINs were different. Please choose again.')
      return
    }
    setBusy(true)
    const error = await setPin(next)
    setBusy(false)
    if (error) {
      setProblem(error)
      setFirst(null)
      setValue('')
    }
  }

  return (
    <div className={styles.form}>
      <p className={styles.lead}>
        {first === null
          ? 'Choose a 4 digit PIN. It opens AmaraGuest on this device.'
          : 'Type the same PIN again.'}
      </p>
      <DigitBoxes
        key={first === null ? 'first' : 'again'}
        length={PIN_LENGTH}
        value={value}
        onChange={typed}
        label={first === null ? 'New PIN' : 'New PIN again'}
        secret
        autoFocus
        disabled={busy}
      />
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.links}>
        <button type="button" className={styles.link} onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </div>
  )
}

// ===== 2. Type the PIN to unlock ==============================================
export function EnterPin() {
  const { email, unlock, forgotPin, signOut } = useAuth()
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function typed(next: string) {
    setValue(next)
    if (next.length < PIN_LENGTH) return
    setBusy(true)
    const result = await unlock(next)
    setBusy(false)
    setValue('')
    if (result === 'wrong') setProblem('That PIN is not right. Please try again.')
    if (result === 'offline') setProblem('No connection. Check the internet, then try again.')
  }

  return (
    <div className={styles.form}>
      <p className={styles.lead}>
        Welcome back. Type your PIN to carry on as <strong>{email}</strong>.
      </p>
      <DigitBoxes
        length={PIN_LENGTH}
        value={value}
        onChange={typed}
        label="Your PIN"
        secret
        autoFocus
        disabled={busy}
      />
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.links}>
        <button type="button" className={styles.link} onClick={forgotPin}>
          Forgot PIN
        </button>
        <button type="button" className={styles.link} onClick={() => void signOut()}>
          Not you? Sign out
        </button>
      </div>
    </div>
  )
}
