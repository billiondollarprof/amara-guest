// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/Away.tsx: what stays on a room's TV after "Exit app": a dark, quiet
 * screen that says which button of the remote brings the TV channels.
 *
 * Why: a page in a TV's browser is not allowed to switch the TV to its
 * channels; only the remote can. So the page gets out of the way and says the
 * one press left. It stays open behind the TV, so the next guest is still
 * welcomed. In our Android app (tv-app/) this screen never shows: Exit app
 * opens the app's own list of what the TV can play.
 *
 * Never: show a guest's name; close the page (nothing could welcome the next
 * guest).
 */
'use client'

import { useEffect } from 'react'
import { isPress } from '@amara/shared'
import { tvFonts } from './fonts'
import styles from './exit.module.css'

export function Away({ venue, onBack }: { venue: string; onBack: () => void }) {
  useEffect(() => {
    // The press that left does not bring it straight back.
    const opened = Date.now()
    const back = (e: Event) => {
      if (Date.now() - opened < 600) return
      if (e instanceof KeyboardEvent) {
        if (!isPress(e.key) || e.repeat) return
        e.preventDefault()
      }
      onBack()
    }
    window.addEventListener('keydown', back)
    window.addEventListener('pointerdown', back)
    return () => {
      window.removeEventListener('keydown', back)
      window.removeEventListener('pointerdown', back)
    }
  }, [onBack])
  return (
    <main className={`${styles.away} ${tvFonts}`}>
      <h1 className={styles.title}>Enjoy your TV</h1>
      <p className={styles.line}>
        Press <kbd>Home</kbd> or <kbd>Input</kbd> on your remote to watch.
      </p>
      <p className={styles.small}>
        Press <kbd>OK</kbd> to come back to {venue}.
      </p>
    </main>
  )
}
