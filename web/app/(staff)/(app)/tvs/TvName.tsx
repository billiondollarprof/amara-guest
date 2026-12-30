// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/TvName.tsx: which TV of the room it is, picked from a list: Bedroom,
 * Sitting room, the names this hotel already uses, or Other to type one.
 *
 * Why: pick, never type (Rhema's rule, CLAUDE.md section 7 there). A name
 * typed once is offered for every room after.
 *
 * Never: offer a name another TV in the same room has.
 */
'use client'

import { useState } from 'react'
import { TV_NAMES } from '@amara/shared'
import type { RoomTv } from '@/lib/venues/tvs'
import { Pick } from '@/lib/ui/Pick'
import styles from '@/lib/ui/panels.module.css'

const OTHER = 'Other'

// What is wrong with a name for a TV in this room; null when it is fine.
export function nameProblem(name: string, taken: string[]): string | null {
  const typed = name.trim().toLowerCase()
  if (!typed) return 'Please say which TV it is.'
  return taken.some((t) => t.toLowerCase() === typed)
    ? 'Another TV in this room has that name.'
    : null
}

type Props = {
  value: string
  onChange: (name: string) => void
  // Every TV here, for the names in use, and the names taken in this room.
  tvs: RoomTv[]
  taken: string[]
}

export function TvName({ value, onChange, tvs, taken }: Props) {
  const used = tvs.flatMap((t) => (t.name ? [t.name] : []))
  const names = [...new Set([...TV_NAMES, ...used.sort()])].filter((n) => !taken.includes(n))
  const [typing, setTyping] = useState(value !== '' && !names.includes(value))
  return (
    <>
      <Pick
        label="Which TV is it?"
        empty="Which TV is it?"
        options={[...names, OTHER].map((n) => ({ value: n, label: n }))}
        value={typing ? OTHER : value}
        onPick={(name) => {
          setTyping(name === OTHER)
          onChange(name === OTHER ? '' : name)
        }}
      />
      {typing && (
        <input
          className={styles.field}
          aria-label="The TV’s name"
          placeholder="Study"
          value={value}
          maxLength={30}
          autoFocus
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </>
  )
}
