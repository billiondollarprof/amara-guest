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
 * The X asks first (Anthony, 2026-12-21): people are waiting, so a floating
 * window says so before the banner goes. Removing it leaves the Requests
 * button on Home and its count; it comes back if more requests arrive.
 *
 * Never: show for nothing waiting; name a guest; remove it on one tap.
 */
'use client'

import { useState } from 'react'
import { useWaiting } from '@/lib/requests/waiting'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Icon } from '@/lib/ui/Icon'
import styles from './bell.module.css'

// The count when the banner was removed, kept for this tab only.
const KEY = 'amara-guest-banner-removed'

export function WaitingBanner() {
  const { mine } = useWaiting()
  const count = mine.length
  const [asking, setAsking] = useState(false)
  const [removedAt, setRemovedAt] = useState<number>(() => {
    try {
      return Number(sessionStorage.getItem(KEY) ?? 0)
    } catch {
      return 0
    }
  })
  if (count === 0 || count <= removedAt) return null
  return (
    <>
      <div className={styles.banner} role="status">
        <span className={styles.bannerDot} aria-hidden="true" />
        <p className={styles.bannerWords}>
          You have <strong>{count}</strong> {count === 1 ? 'request' : 'requests'} waiting for your
          action.
        </p>
        <a href="#for-you" className={styles.bannerGo}>
          {count === 1 ? 'See it' : 'See them'}
        </a>
        <button
          type="button"
          className={styles.bannerX}
          aria-label="Remove this banner"
          onClick={() => setAsking(true)}
        >
          <Icon name="x" size={18} />
        </button>
      </div>
      {asking && (
        <ConfirmWindow
          title={count === 1 ? 'A guest is waiting' : `${count} guests are waiting`}
          why="Attend to them, or remove this banner? The Requests button on Home keeps the count."
          action="Remove the banner"
          run={async () => null}
          onDone={() => {
            try {
              sessionStorage.setItem(KEY, String(count))
            } catch {
              // The banner is simply gone for this visit.
            }
            setRemovedAt(count)
            setAsking(false)
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  )
}
