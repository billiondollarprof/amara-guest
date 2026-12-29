// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/TvWindow.tsx: one TV: its room, whether it is on, when it was paired,
 * and Unpair, which asks first.
 *
 * Never: unpair on one tap, or offer it without admin access (the database
 * refuses it too).
 */
'use client'

import { useState } from 'react'
import { useVenue } from '@/lib/venues/context'
import type { Room } from '@/lib/venues/data'
import { nudgeTvs } from '@/lib/stays/nudge'
import { ago, unpairTv, type RoomTv } from '@/lib/venues/tvs'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { FloatingWindow, floatingStyles } from '@/lib/ui/FloatingWindow'

type Props = { room: Room; tv: RoomTv; on: boolean; onChanged: () => void; onClose: () => void }

export function TvWindow({ room, tv, on, onChanged, onClose }: Props) {
  const { db, venue } = useVenue()
  const [asking, setAsking] = useState(false)
  const restaurant = venue.kind === 'restaurant'
  const name = restaurant ? room.number : `Room ${room.number}`
  if (asking)
    return (
      <ConfirmWindow
        title={`Unpair the TV in ${name}?`}
        why={`It stops showing ${restaurant ? 'your menu' : 'this room'} and shows a new code instead.`}
        action="Unpair TV"
        doing="Unpairing…"
        danger
        run={async () => {
          const { problem } = await unpairTv(db, room.id)
          if (problem === null) nudgeTvs(db, venue.id)
          return problem
        }}
        onDone={() => {
          onChanged()
          onClose()
        }}
        onCancel={() => setAsking(false)}
      />
    )
  return (
    <FloatingWindow
      title={`The TV in ${name}`}
      why={
        on
          ? `It is on. Paired ${ago(tv.paired_at)}.`
          : `It is off, or has no internet. ${tv.last_seen_at ? `Last on ${ago(tv.last_seen_at)}. ` : ''}Paired ${ago(tv.paired_at)}.`
      }
      onClose={onClose}
    >
      <div className={floatingStyles.buttons}>
        <button type="button" className={floatingStyles.button} onClick={onClose}>
          Close
        </button>
        <button type="button" className={floatingStyles.danger} onClick={() => setAsking(true)}>
          Unpair TV
        </button>
      </div>
    </FloatingWindow>
  )
}
