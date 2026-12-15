// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * (app)/layout.tsx: the frame for every staff screen after sign in. It
 * loads the person's venues once; a new owner sets one up first (someone
 * taken off a team is told so, BUILD A.3); then
 * every screen sits inside the Shell and moves without a reload.
 *
 * Why: one place decides "signed in, unlocked, has a venue" so no screen
 * can forget to check it.
 *
 * Never: show a screen to somebody not ready; they go back to sign in.
 */
'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth/session'
import { rememberReturn } from '@/lib/auth/return'
import { useVenueLoad, VenueProvider } from '@/lib/venues/context'
import { GoneNotice } from './_shell/GoneNotice'
import { SetupVenue } from './_shell/SetupVenue'
import { Shell } from './_shell/Shell'
import styles from './_shell/welcome.module.css'

export default function StaffAppLayout({ children }: { children: React.ReactNode }) {
  const { status, signOut, lock } = useAuth()
  const router = useRouter()
  const load = useVenueLoad()
  // Someone taken off the team may still set up a venue of their own.
  const [ownVenue, setOwnVenue] = useState(false)

  useEffect(() => {
    if (status === 'ready' || status === 'loading') return
    rememberReturn(location.pathname + location.search)
    router.replace('/sign-in/')
  }, [status, router])

  if (status !== 'ready') return null

  // ===== 1. Loading, or a problem loading ===================================
  if (load.kind === 'loading')
    return (
      <div className={styles.loading} role="status">
        <span className={styles.loadingMark}>A</span>
        <span>Opening your venue…</span>
      </div>
    )
  if (load.kind === 'problem')
    return (
      <div className={styles.loading}>
        <p role="alert">{load.problem}</p>
        <button type="button" className={styles.retry} onClick={load.retry}>
          Try again
        </button>
      </div>
    )

  // ===== 2. A new owner: set up the venue, beside a photograph ==============
  if (load.kind === 'none')
    return (
      <div className={styles.split}>
        <aside className={styles.picture}>
          <p className={styles.pictureMark}>
            Amara <em>Guest</em>
          </p>
          <p className={styles.pictureLine}>Every guest, welcomed by name.</p>
        </aside>
        <main className={styles.form}>
          {load.gone.length > 0 && !ownVenue ? (
            <GoneNotice
              venueName={load.gone[0]!}
              onCheck={() => void load.reload()}
              onOwnVenue={() => setOwnVenue(true)}
            />
          ) : (
            <SetupVenue
              db={load.db}
              onCreated={() => {
                router.replace('/rooms/')
                void load.reload()
              }}
            />
          )}
          <div className={styles.quietLinks}>
            <button type="button" className={styles.quietLink} onClick={lock}>
              Lock
            </button>
            <button type="button" className={styles.quietLink} onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </main>
      </div>
    )

  // ===== 3. The venue's screens ============================================
  return (
    <VenueProvider state={load.state}>
      <Shell>{children}</Shell>
    </VenueProvider>
  )
}
