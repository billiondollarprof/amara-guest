// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * ConfirmWindow.tsx: "Are you sure?" in the middle of the screen, with
 * Cancel and the action, for a button that changes something that matters
 * but can be put right (HOTEL-OPS.md item 1). The hard to undo ones use
 * PinWindow instead.
 *
 * Never: act on Cancel; let a second tap run the action twice.
 */
'use client'

import { useRef, useState } from 'react'
import { FloatingWindow, floatingStyles as styles } from './FloatingWindow'

type Props = {
  title: string
  why?: string
  warn?: string | null
  // The word on the button, e.g. "Unpair the TV".
  action: string
  // The word while it runs, e.g. "Unpairing…".
  doing?: string
  // Red for an action that takes something away.
  danger?: boolean
  // The action: null when done, or a plain sentence on what went wrong.
  run: () => Promise<string | null>
  onDone: () => void
  onCancel: () => void
}

export function ConfirmWindow({
  title,
  why,
  warn,
  action,
  doing,
  danger = false,
  run,
  onDone,
  onCancel,
}: Props) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps run once.
  const running = useRef(false)

  async function go() {
    if (running.current) return
    running.current = true
    setBusy(true)
    setProblem(null)
    const answer = await run()
    running.current = false
    setBusy(false)
    if (answer === null) onDone()
    else setProblem(answer)
  }

  return (
    <FloatingWindow title={title} why={why} warn={warn} busy={busy} onClose={onCancel}>
      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : null}
      <div className={styles.buttons}>
        <button type="button" className={styles.button} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={danger ? styles.danger : styles.go}
          disabled={busy}
          autoFocus
          onClick={() => void go()}
        >
          {busy ? (doing ?? 'One moment…') : action}
        </button>
      </div>
    </FloatingWindow>
  )
}
