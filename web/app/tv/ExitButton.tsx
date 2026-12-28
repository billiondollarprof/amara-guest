// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/ExitButton.tsx: "Exit app", top left on every screen of a room's TV,
 * so a guest who wants to watch TV always sees the way out.
 *
 * Why: Anthony, 2026-12-28. The remote's buttons now open the Concierge, so
 * leaving needs a button of its own. Up (or Back) on the remote lights it,
 * OK presses it, any other arrow goes back down.
 *
 * Never: leave on one stray press; it must be lit first, or tapped.
 */
'use client'

import { useEffect, useRef } from 'react'
import styles from './exit.module.css'

export function ExitButton({ lit, onExit }: { lit: boolean; onExit: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  // The browser's focus follows, for screen readers.
  useEffect(() => {
    if (lit) button.current?.focus({ preventScroll: true })
    else button.current?.blur()
  }, [lit])
  return (
    <button
      ref={button}
      type="button"
      data-exit=""
      tabIndex={-1}
      className={`${styles.exit} ${lit ? styles.lit : ''}`}
      onClick={onExit}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
      Exit app
    </button>
  )
}
