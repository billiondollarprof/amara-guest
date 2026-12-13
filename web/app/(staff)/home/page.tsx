// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/page.tsx: where staff land once signed in and unlocked.
 *
 * Why: the first screen behind sign in. Venue setup and Rooms come next
 * (BUILD step 2.2); for now it shows who is signed in, and Lock and Sign out.
 *
 * Never: show anything to somebody not ready; they go back to sign in.
 */
'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth/session'
import styles from '../sign-in/sign-in.module.css'

export default function HomePage() {
  const { status, email, lock, signOut } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (status !== 'ready' && status !== 'loading') router.replace('/sign-in/')
  }, [status, router])

  if (status !== 'ready') return null
  return (
    <main className={styles.page}>
      <section className={styles.card}>
        <p className={styles.mark}>Amara Guest</p>
        <h1 className={styles.title}>Welcome</h1>
        <p className={styles.lead}>
          You are signed in as <strong>{email}</strong>. Your hotel and its rooms come here next.
        </p>
        <div className={styles.links}>
          <button type="button" className={styles.link} onClick={lock}>
            Lock
          </button>
          <button type="button" className={styles.link} onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </section>
    </main>
  )
}
