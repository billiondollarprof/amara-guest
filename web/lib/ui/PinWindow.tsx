// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * PinWindow.tsx: "Are you sure?" with the person's own PIN, for the actions
 * that are hard to undo: check out, let a guest leave owing, remove a
 * payment, take someone off the team, cancel a booking, a new booking key
 * (Anthony, 2026-12-16, HOTEL-OPS.md item 1).
 *
 * Why: as Rhema's components/shifts/PinWindow.tsx. The PIN goes to the
 * database with the action, which checks it (20261216050000_pin_actions).
 * Five wrong PINs lock the PIN, as on the lock screen: the person signs in
 * again with an email code.
 *
 * Never: keep the PIN after it is sent; check the PIN here; act on Cancel.
 */
'use client'

import { useRef, useState } from 'react'
import { PIN_LENGTH } from '@/lib/auth/config'
import { PIN_LOCKED } from '@/lib/auth/pin-door'
import { useAuth } from '@/lib/auth/session'
import { DigitBoxes } from './DigitBoxes'
import { FloatingWindow, floatingStyles as styles } from './FloatingWindow'

type Props = {
  title: string
  why?: string
  warn?: string | null
  action: string
  doing?: string
  danger?: boolean
  // The action with the PIN: null when done, PIN_LOCKED, or a plain sentence.
  run: (pin: string) => Promise<string | null>
  onDone: () => void
  onCancel: () => void
}

export function PinWindow({
  title,
  why,
  warn,
  action,
  doing,
  danger = false,
  run,
  onDone,
  onCancel,
}: Props) {
  const auth = useAuth()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps send once.
  const sending = useRef(false)

  // ===== 1. Send the PIN once; the database decides =====
  async function go(typed: string) {
    if (sending.current || typed.length !== PIN_LENGTH) return
    sending.current = true
    setBusy(true)
    setProblem(null)
    const answer = await run(typed)
    sending.current = false
    setPin('')
    setBusy(false)
    if (answer === null) return onDone()
    if (answer === PIN_LOCKED) return void auth.signOut()
    setProblem(answer)
  }

  // ===== 2. The window =====
  return (
    <FloatingWindow title={title} why={why} warn={warn} busy={busy} onClose={onCancel}>
      <p className={styles.hint}>Type your PIN to confirm</p>
      <div className={styles.digits}>
        <DigitBoxes
          length={PIN_LENGTH}
          value={pin}
          onChange={(next) => {
            // The box stays usable while it checks, so a wrong PIN can be typed
            // again at once, without tapping the box first.
            if (sending.current) return
            setPin(next)
            if (next.length === PIN_LENGTH) void go(next)
          }}
          label="Your PIN"
          secret
          autoFocus
        />
      </div>
      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : null}
      <div className={styles.buttons}>
        <button type="button" className={styles.button} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={danger ? styles.danger : styles.go}
          disabled={busy || pin.length !== PIN_LENGTH}
          onClick={() => void go(pin)}
        >
          {busy ? (doing ?? 'Checking…') : action}
        </button>
      </div>
    </FloatingWindow>
  )
}
