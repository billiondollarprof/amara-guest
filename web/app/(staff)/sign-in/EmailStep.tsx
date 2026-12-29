// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * EmailStep.tsx: ask for the email, then the code sent to it.
 *
 * Why: sign in is an email code, never a password (Anthony's rule). The
 * same two steps confirm it is you when a PIN is locked or forgotten.
 */
'use client'

import { useEffect, useState } from 'react'
import { cleanEmail } from '@amara/shared'
import { CODE_LENGTH, EMAIL_HAS_CODE } from '@/lib/auth/config'
import { useAuth } from '@/lib/auth/session'
import { DigitBoxes } from '@/lib/ui/DigitBoxes'
import styles from './sign-in.module.css'

const RESEND_AFTER_S = 60

export function EmailStep({ intro }: { intro: string }) {
  const { email: known, requestCode, verifyCode, notice } = useAuth()
  const [typed, setTyped] = useState(known)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // The app's own line (such as why somebody was signed out) shows until
  // something more recent replaces it.
  const shown = problem ?? notice
  const [wait, setWait] = useState(0)

  // ===== 0. An invitation link carries the email (?email=, OPEN.md 45) =====
  // Filled in after the first draw, so the page the server built matches.
  useEffect(() => {
    if (known) return
    const given = cleanEmail(new URLSearchParams(location.search).get('email') ?? '')
    if (given) void Promise.resolve().then(() => setTyped(given))
  }, [known])

  // ===== 1. The countdown before a new code may be asked for ===============
  useEffect(() => {
    if (wait <= 0) return
    const timer = window.setTimeout(() => setWait(wait - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [wait])

  async function send(address: string) {
    setBusy(true)
    setProblem(null)
    const error = await requestCode(address)
    setBusy(false)
    if (error) return setProblem(error)
    setSentTo(address)
    setCode('')
    setWait(RESEND_AFTER_S)
  }

  // ===== 2. Step one: the email =============================================
  async function submitEmail(event: React.FormEvent) {
    event.preventDefault()
    const address = cleanEmail(typed)
    if (!address) return setProblem('Please check the email address.')
    await send(address)
  }

  // ===== 3. Step two: the code, checked as soon as it is complete ==========
  async function typedCode(value: string) {
    setCode(value)
    if (value.length < CODE_LENGTH || !sentTo) return
    setBusy(true)
    setProblem(null)
    const error = await verifyCode(sentTo, value)
    setBusy(false)
    if (error) {
      setProblem(error)
      setCode('')
    }
  }

  if (!sentTo) {
    return (
      <form onSubmit={submitEmail} className={styles.form} noValidate>
        <p className={`${styles.lead} ${styles.centred}`}>{intro}</p>
        <label className={styles.label} htmlFor="email">
          Your work email
        </label>
        <input
          id="email"
          className={styles.field}
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          autoFocus
        />
        {shown && (
          <p className={styles.problem} role="alert">
            {shown}
          </p>
        )}
        <button className={styles.primary} type="submit" disabled={busy}>
          {busy ? 'Sending…' : 'Send me a code'}
        </button>
      </form>
    )
  }

  return (
    <div className={styles.form}>
      <p className={`${styles.lead} ${styles.centred}`}>
        {EMAIL_HAS_CODE ? (
          <>
            We sent a code to <strong>{sentTo}</strong>. Type it here.
          </>
        ) : (
          <>
            We sent a code to <strong>{sentTo}</strong>. Type it here, or open the link in that
            email on this device.
          </>
        )}
      </p>
      <div className={styles.boxes}>
        <DigitBoxes
          length={CODE_LENGTH}
          value={code}
          onChange={typedCode}
          label="The code from the email"
          autoFocus
          disabled={busy}
        />
      </div>
      {problem && (
        <p className={`${styles.problem} ${styles.centred}`} role="alert">
          {problem}
        </p>
      )}
      <div className={`${styles.links} ${styles.linksCentred}`}>
        <button
          type="button"
          className={styles.link}
          disabled={busy || wait > 0}
          onClick={() => void send(sentTo)}
        >
          {wait > 0 ? `Send a new code in ${wait}s` : 'Send a new code'}
        </button>
        <button type="button" className={styles.link} onClick={() => setSentTo(null)}>
          Use another email
        </button>
      </div>
    </div>
  )
}
