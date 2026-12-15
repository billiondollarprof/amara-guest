// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/HookWindow.tsx: the floating window that asks before a booking
 * system key is made or stopped, and then shows a new key once, to copy.
 *
 * Why: confirmations are floating windows that say what is about to
 * happen (Rhema CLAUDE.md section 7, matched). A new key stops the old one
 * at once, so the admin is told before, not after.
 *
 * Never: keep the key after the window closes.
 */
'use client'

import { useEffect, useState } from 'react'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  asking: 'make' | 'stop'
  hasKey: boolean
  made: string | null
  busy: boolean
  problem: string | null
  onYes: () => void
  onClose: () => void
}

export function HookWindow({ asking, hasKey, made, busy, problem, onYes, onClose }: Props) {
  const [copied, setCopied] = useState<boolean | null>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  async function copy() {
    if (!made) return
    try {
      await navigator.clipboard.writeText(made)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const title = made
    ? 'Your new key'
    : asking === 'make'
      ? hasKey
        ? 'Make a new key?'
        : 'Make a key?'
      : 'Stop the key?'
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className={styles.panelTitle}>{title}</h2>
        {made ? (
          <>
            <p className={styles.lead}>
              Copy it now and put it in your booking system. It is shown only this once.
            </p>
            <input
              className={styles.field}
              aria-label="New key"
              readOnly
              value={made}
              onFocus={(e) => e.target.select()}
            />
            {copied === false && (
              <p className={styles.quiet}>
                This device would not copy. Select the key and copy it.
              </p>
            )}
            <div className={styles.windowActions}>
              <button type="button" className={styles.link} onClick={onClose}>
                Done
              </button>
              <button type="button" className={styles.primary} onClick={() => void copy()}>
                {copied ? 'Copied' : 'Copy the key'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className={styles.lead}>
              {asking === 'stop'
                ? 'Your booking system can no longer send bookings here until you make a new key.'
                : hasKey
                  ? 'The key working now stops at once. Your booking system needs the new one.'
                  : 'A key lets your booking system send bookings here. You see it once, to copy.'}
            </p>
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            <div className={styles.windowActions}>
              <button type="button" className={styles.link} onClick={onClose}>
                {asking === 'stop' ? 'Keep it' : 'Not now'}
              </button>
              <button type="button" className={styles.primary} disabled={busy} onClick={onYes}>
                {busy ? 'One moment…' : asking === 'stop' ? 'Stop the key' : 'Make the key'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
