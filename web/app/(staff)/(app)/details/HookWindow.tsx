// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/HookWindow.tsx: the floating window that shows a new booking
 * system key once, to copy.
 *
 * Why: the key is kept only as its fingerprint, so this is the one time it
 * can be seen. Asking before a key is made or stopped, with the admin's
 * PIN, is PinWindow's job (BookingSystem.tsx, HOTEL-OPS.md item 1).
 *
 * Never: keep the key after the window closes.
 */
'use client'

import { useEffect, useState } from 'react'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  made: string
  onClose: () => void
}

export function HookWindow({ made, onClose }: Props) {
  const [copied, setCopied] = useState<boolean | null>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  async function copy() {
    try {
      await navigator.clipboard.writeText(made)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const title = 'Your new key'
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
          <p className={styles.quiet}>This device would not copy. Select the key and copy it.</p>
        )}
        <div className={styles.windowActions}>
          <button type="button" className={styles.link} onClick={onClose}>
            Done
          </button>
          <button type="button" className={styles.primary} onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy the key'}
          </button>
        </div>
      </div>
    </div>
  )
}
