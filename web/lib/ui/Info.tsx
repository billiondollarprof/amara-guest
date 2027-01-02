// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/ui/Info.tsx: a small "i" to tap beside something that needs
 * explaining. It opens a window with a few plain lines.
 *
 * Why: Anthony, 2026-12-23: an "i" beside anything that needs explaining,
 * first "A run of rooms". The screen stays short; the words are there for
 * whoever wants them.
 *
 * Never: put here what a person must know to finish the job. That belongs
 * on the screen.
 */
'use client'

import { useState } from 'react'
import { FloatingWindow, floatingStyles } from './FloatingWindow'
import styles from './info.module.css'

export function Info({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className={styles.info}
        aria-label={`About: ${title}`}
        onClick={() => setOpen(true)}
      >
        <span aria-hidden="true">i</span>
      </button>
      {open && (
        <FloatingWindow title={title} onClose={() => setOpen(false)}>
          <div className={styles.words}>{children}</div>
          <div className={floatingStyles.buttons}>
            <button
              type="button"
              className={floatingStyles.go}
              autoFocus
              onClick={() => setOpen(false)}
            >
              OK
            </button>
          </div>
        </FloatingWindow>
      )}
    </>
  )
}
