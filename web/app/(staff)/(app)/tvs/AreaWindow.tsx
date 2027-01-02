// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/AreaWindow.tsx: an area with the hotel's own name, such as Pool bar or a
 * second restaurant, and what its TVs show.
 *
 * Why: Anthony, 2026-12-30: a hotel can have more than one restaurant.
 *
 * Never: offer it without admin access (the database refuses it too).
 */
'use client'

import { useRef, useState } from 'react'
import { AREA_CHOICES, type AreaKind } from '@amara/shared'
import { useVenue } from '@/lib/venues/context'
import { wantArea } from '@/lib/venues/data'
import { FloatingWindow, floatingStyles as styles } from '@/lib/ui/FloatingWindow'
import { Pick } from '@/lib/ui/Pick'
import panels from '@/lib/ui/panels.module.css'
import own from './tvs.module.css'

type Props = { onMade: (id: string) => Promise<void>; onClose: () => void }

export function AreaWindow({ onMade, onClose }: Props) {
  const { db, venue } = useVenue()
  const [name, setName] = useState('')
  const [kind, setKind] = useState<AreaKind | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps run once.
  const running = useRef(false)

  async function add(event: React.FormEvent) {
    event.preventDefault()
    if (running.current) return
    if (!name.trim()) return setProblem('Please type its name.')
    if (!kind) return setProblem('Please pick what its TVs show.')
    running.current = true
    setBusy(true)
    setProblem(null)
    const answer = await wantArea(db, venue.id, kind, name.trim())
    if (answer.data !== null) await onMade(answer.data)
    running.current = false
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onClose()
  }

  return (
    <FloatingWindow title="Add an area" busy={busy} onClose={onClose}>
      <form onSubmit={(e) => void add(e)} noValidate>
        <div className={own.ask}>
          <label className={panels.label} htmlFor="area-name">
            Its name
          </label>
          <input
            id="area-name"
            className={panels.field}
            value={name}
            maxLength={40}
            placeholder="Pool bar"
            autoComplete="off"
            autoFocus
            onChange={(e) => {
              setProblem(null)
              setName(e.target.value)
            }}
          />
          <span className={panels.label} id="area-shows">
            What its TVs show
          </span>
          <Pick
            labelledBy="area-shows"
            empty="Pick one"
            options={AREA_CHOICES}
            value={kind}
            onPick={(next) => {
              setProblem(null)
              setKind(next)
            }}
          />
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
        </div>
        <div className={styles.buttons}>
          <button type="button" className={styles.button} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={styles.go} disabled={busy}>
            {busy ? 'Adding…' : 'Add the area'}
          </button>
        </div>
      </form>
    </FloatingWindow>
  )
}
