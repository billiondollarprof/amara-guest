// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * TvSection.tsx: the TV part of a restaurant screen's window. (A hotel's
 * TVs have a screen of their own, tvs/.) No TV: type the 6 letters
 * the TV shows. A TV: when it was paired, when it last called, and Unpair
 * (which asks first).
 *
 * Why: pairing happens once per TV, standing in the room with the TV
 * showing its code (PLAN.md section 5), so it lives on the room.
 *
 * Never: offer pairing without the Pair TVs tick, or Unpair without admin
 * access (the database refuses both anyway); accept anything but 6 letters.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { ago, pairTv, unpairTv, type RoomTv } from '@/lib/venues/tvs'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  roomId: string
  tv: RoomTv | null
  canEdit: boolean
  canPair: boolean
  // A restaurant's TV shows the menu, not a room.
  restaurant: boolean
  onChanged: () => void
}

export function TvSection({
  db,
  venueId,
  roomId,
  tv,
  canEdit,
  canPair,
  restaurant,
  onChanged,
}: Props) {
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
    const answer = await pairTv(db, venueId, roomId, letters, { name: null, replaces: null })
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

  return (
    <div className={styles.tvBox} role="group" aria-label="TV">
      <p className={styles.label}>TV</p>
      {tv ? (
        <p className={styles.quiet}>
          Paired {ago(tv.paired_at)}. Last checked in {ago(tv.last_seen_at)}.
        </p>
      ) : (
        <p className={styles.quiet}>
          {canPair
            ? 'No TV yet. Open amaraGUEST on the TV; it shows 6 letters. Type them here.'
            : 'No TV yet. An admin or the front desk pairs one.'}
        </p>
      )}
      {canPair && !tv && (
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
      {canEdit && tv && (
        <button type="button" className={styles.link} onClick={() => setConfirming(true)}>
          Unpair TV
        </button>
      )}
      {confirming && tv && (
        <ConfirmWindow
          title="Unpair this TV?"
          why={
            restaurant
              ? 'The TV stops showing your menu and shows a new code instead.'
              : 'The TV stops showing this room and shows a new code instead.'
          }
          action="Unpair TV"
          doing="Unpairing…"
          danger
          run={async () => (await unpairTv(db, tv.tv_id)).problem}
          onDone={() => {
            setConfirming(false)
            setProblem(null)
            setSaved('TV unpaired. It now shows a new code.')
            onChanged()
          }}
          onCancel={() => setConfirming(false)}
        />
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
