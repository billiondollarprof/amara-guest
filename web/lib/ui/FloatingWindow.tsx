// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * FloatingWindow.tsx: the window in the middle of the screen that asks "are
 * you sure?", or asks for the PIN, before something that matters.
 *
 * Why: Anthony, 2026-12-16 (HOTEL-OPS.md item 1): "a window. It just appears
 * in the middle ... are you sure you want to check out this guest ... cancel
 * button and then check out", with a short line of what it changes, two
 * lines at most. As Rhema's components/confirm/FloatingWindow.tsx: it blocks
 * the page behind it, says what is about to happen, then asks.
 *
 * How: it is drawn straight onto the page (a portal), so it floats above any
 * other window it was opened from, whatever that window's frosted glass does.
 * Escape and a tap on the dark part behind are Cancel, unless it is busy.
 *
 * Never: act on a tap outside, Escape or Cancel; open inside the page.
 */
'use client'

import { useEffect, useId } from 'react'
import { createPortal } from 'react-dom'
import styles from './floating.module.css'

type Props = {
  title: string
  // One or two plain lines on what this changes.
  why?: string
  // A line that needs noticing (money still owed), shown in its own colour.
  warn?: string | null
  // True while the action runs: nothing closes it then.
  busy?: boolean
  onClose: () => void
  children: React.ReactNode
}

export function FloatingWindow({ title, why, warn, busy = false, onClose, children }: Props) {
  const titleId = useId()

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || busy) return
      // Only this window closes, not the one it was opened from.
      e.stopImmediatePropagation()
      onClose()
    }
    // Capture, so this window hears Escape before the one under it.
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose, busy])

  // It only opens after a tap, so the page is there; the static build draws nothing.
  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      className={styles.backdrop}
      onClick={(e) => {
        e.stopPropagation()
        if (!busy) onClose()
      }}
    >
      <div
        className={styles.window}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {why ? <p className={styles.why}>{why}</p> : null}
        {warn ? <p className={styles.warn}>{warn}</p> : null}
        {children}
      </div>
    </div>,
    document.body,
  )
}

export { styles as floatingStyles }
