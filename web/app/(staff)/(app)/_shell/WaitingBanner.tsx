// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/WaitingBanner.tsx: on Home, the first banner under the top bar
 * while requests wait for this person's job: "You have 3 requests waiting
 * for your action", and a button to them.
 *
 * Why: Anthony, 2026-12-18 (HOME-SCREEN.md): "A banner that opens when
 * requests are waiting, and sits above any other banner, because it needs
 * action now." The frame draws it above the new request alert, so nothing
 * sits over it.
 *
 * Never: show for nothing waiting; name a guest.
 */
'use client'

import { useWaiting } from '@/lib/requests/waiting'
import styles from './bell.module.css'

export function WaitingBanner() {
  const { mine } = useWaiting()
  const count = mine.length
  if (count === 0) return null
  return (
    <div className={styles.banner} role="status">
      <span className={styles.bannerDot} aria-hidden="true" />
      <p className={styles.bannerWords}>
        You have <strong>{count}</strong> {count === 1 ? 'request' : 'requests'} waiting for your
        action.
      </p>
      <a href="#for-you" className={styles.bannerGo}>
        {count === 1 ? 'See it' : 'See them'}
      </a>
    </div>
  )
}
