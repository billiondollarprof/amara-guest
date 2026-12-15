// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/GoneNotice.tsx: what someone taken off a team sees after signing
 * in, in place of "Set up your venue" (BUILD A.3).
 *
 * Why: without it, a housekeeper taken off would be asked to set up a
 * hotel, which reads as if their work had vanished.
 *
 * Never: say who took them off or why. The record stays with the owner.
 */
'use client'

import styles from '@/lib/ui/panels.module.css'

type Props = { venueName: string; onCheck: () => void; onOwnVenue: () => void }

export function GoneNotice({ venueName, onCheck, onOwnVenue }: Props) {
  return (
    <section className={styles.panel} aria-labelledby="gone-title">
      <h1 id="gone-title" className={styles.panelTitle}>
        You are no longer on the team
      </h1>
      <p className={styles.lead}>
        {venueName} has taken you off its team. If this is a mistake, please ask the owner or a
        manager to put you back, then tap Check again.
      </p>
      <div className={styles.windowActions}>
        <button type="button" className={styles.link} onClick={onOwnVenue}>
          Set up a venue of your own
        </button>
        <button type="button" className={styles.primary} onClick={onCheck}>
          Check again
        </button>
      </div>
    </section>
  )
}
