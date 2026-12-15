// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * TvSection.tsx: the TV part of a room's window. No TV: type the 6 letters
 * the TV shows. A TV: when it was paired, when it last called, and Unpair
 * (which asks first).
 *
 * Why: pairing happens once per TV, standing in the room with the TV
 * showing its code (PLAN.md section 5), so it lives on the room.
 *
 * Never: offer pairing to front desk (the database refuses it anyway), or
 * accept anything but the 6 letters.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { pairTv, unpairTv, type RoomTv } from '@/lib/venues/tvs'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  roomId: string
  tv: RoomTv | null
  canEdit: boolean
  // A restaurant's TV shows the menu, not a room.
  restaurant: boolean
  onChanged: () => void
}

// "a moment ago", "12 minutes ago", "3 hours ago", or the date.
function ago(iso: string | null): string {
  if (!iso) return 'not yet'
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (minutes < 2) return 'a moment ago'
  if (minutes < 60) return `${minutes} minutes ago`
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)} hours ago`
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' }).format(new Date(iso))
}

export function TvSection({ db, venueId, roomId, tv, canEdit, restaurant, onChanged }: Props) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  async function pair() {
    const letters = code.toUpperCase().replace(/[^A-Z]/g, '')
    if (letters.length !== 6) return setProblem('The code is the 6 letters on the TV.')
    setBusy(true)
    setProblem(null)
    const answer = await pairTv(db, venueId, roomId, letters)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    setCode('')
    setSaved(
      restaurant
        ? 'TV paired. It shows your menu within a few seconds.'
        : 'TV paired. It shows this room within a few seconds.',
    )
    onChanged()
  }

  async function unpair() {
    setBusy(true)
    setProblem(null)
    const answer = await unpairTv(db, roomId)
    setBusy(false)
    setConfirming(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    setSaved('TV unpaired. It now shows a new code.')
    onChanged()
  }

  return (
    <div className={styles.tvBox} role="group" aria-label="TV">
      <p className={styles.label}>TV</p>
      {tv ? (
        <p className={styles.quiet}>
          Paired {ago(tv.paired_at)}. Last checked in {ago(tv.last_seen_at)}.
        </p>
      ) : (
        <p className={styles.quiet}>
          {canEdit
            ? 'No TV yet. Open Amara Guest on the TV; it shows 6 letters. Type them here.'
            : 'No TV yet. The owner, a manager or a supervisor with admin access pairs one.'}
        </p>
      )}
      {canEdit && !tv && (
        <div className={styles.tvRow}>
          <input
            className={styles.field}
            aria-label="Code on the TV"
            value={code}
            maxLength={9}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            placeholder="ABCDEF"
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void pair()
              }
            }}
          />
          <button
            type="button"
            className={styles.primary}
            disabled={busy}
            onClick={() => void pair()}
          >
            {busy ? 'Pairing…' : 'Pair a TV'}
          </button>
        </div>
      )}
      {canEdit && tv && !confirming && (
        <button type="button" className={styles.link} onClick={() => setConfirming(true)}>
          Unpair TV
        </button>
      )}
      {canEdit && tv && confirming && (
        <div>
          <p className={styles.lead}>
            {restaurant
              ? 'The TV stops showing your menu and shows a new code instead.'
              : 'The TV stops showing this room and shows a new code instead.'}
          </p>
          <div className={styles.windowActions}>
            <button type="button" className={styles.link} onClick={() => setConfirming(false)}>
              Keep it
            </button>
            <button
              type="button"
              className={styles.primary}
              disabled={busy}
              onClick={() => void unpair()}
            >
              Unpair TV
            </button>
          </div>
        </div>
      )}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className={styles.saved} role="status">
          {saved}
        </p>
      )}
    </div>
  )
}
