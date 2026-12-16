// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * sign-in/page.tsx: the one page for signing in, choosing a PIN and
 * unlocking. It shows the step that fits the person's status.
 *
 * Why: one address for every sign in step, so a refresh at any point lands
 * on the right step, and nothing is ever half signed in.
 *
 * Never: hold any venue or guest data. Once ready, it moves on to the
 * screen the person was on (auth/return.ts), or Home.
 */
'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth/session'
import { takeReturn } from '@/lib/auth/return'
import { EmailStep } from './EmailStep'
import { ChoosePin, EnterPin } from './PinStep'
import { SignInPhotos } from './SignInPhotos'
import { LogoMark } from '@/lib/brand/Logo'
import styles from './sign-in.module.css'

export default function SignInPage() {
  const { status, canGoBackToPin, cancelForgotPin } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (status === 'ready') router.replace(takeReturn())
  }, [status, router])

  return (
    <main className={styles.page}>
      <SignInPhotos />
      <section className={styles.card} aria-busy={status === 'loading' || status === 'ready'}>
        <p className={styles.mark}>
          <LogoMark size={80} label="AmaraGuest" />
        </p>
        <h1 className={styles.title}>{TITLES[status]}</h1>
        {status === 'not-configured' && (
          <p className={styles.lead}>Sign in is not switched on for this copy of the app.</p>
        )}
        {status === 'signed-out' && (
          <EmailStep intro="We will email you a code. No password to remember." />
        )}
        {status === 'confirm-email' && (
          <EmailStep intro="To choose a new PIN, first confirm it is you with a code sent to your email." />
        )}
        {status === 'confirm-email' && canGoBackToPin && (
          <button type="button" className={styles.quietCentre} onClick={cancelForgotPin}>
            Back to my PIN
          </button>
        )}
        {status === 'needs-pin' && <ChoosePin />}
        {status === 'locked' && <EnterPin />}
      </section>
      <p className={styles.footer}>AmaraGuest, by StellaXafe Technologies Limited</p>
    </main>
  )
}

const TITLES: Record<ReturnType<typeof useAuth>['status'], string> = {
  loading: 'One moment',
  'not-configured': 'Sign in',
  'signed-out': 'Sign in',
  'confirm-email': 'Confirm it is you',
  'needs-pin': 'Choose your PIN',
  locked: 'Welcome back',
  ready: 'Welcome',
}
