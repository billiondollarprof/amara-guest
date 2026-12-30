// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/TvWindow.tsx: a room's TVs. One TV: whether it is on, when it was
 * paired, its name, and Unpair, which asks first. More than one: pick which.
 *
 * Never: unpair on one tap, or offer it without admin access (the database
 * refuses it too).
 */
'use client'

import { useState } from 'react'
import { TVS_IN_AN_AREA, TVS_IN_A_ROOM, tvLabels } from '@amara/shared'
import { useVenue } from '@/lib/venues/context'
import type { Room } from '@/lib/venues/data'
import { nudgeTvs } from '@/lib/stays/nudge'
import { ago, isOn, nameTv, unpairTv, type RoomTv } from '@/lib/venues/tvs'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Cut } from '@/lib/ui/Cut'
import { FloatingWindow, floatingStyles as styles } from '@/lib/ui/FloatingWindow'
import { nameProblem, TvName } from './TvName'
import own from './tvs.module.css'

type Props = {
  room: Room
  // This room's TVs, and every TV at the venue (for the names in use).
  here: RoomTv[]
  tvs: RoomTv[]
  // When the list was fetched; null while it is on its way.
  asOf: number | null
  onChanged: () => void
  // Pair one more TV with this room.
  onAdd: () => void
  onClose: () => void
}

export function TvWindow({ room, here, tvs, asOf, onChanged, onAdd, onClose }: Props) {
  const { db, venue, canEdit } = useVenue()
  const restaurant = venue.kind === 'restaurant'
  const [picked, setPicked] = useState<string | null>(null)
  const [step, setStep] = useState<'look' | 'name' | 'unpair'>('look')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const labels = tvLabels(here.map((t) => t.name))
  const area = Boolean(room.area)
  const place = restaurant || area ? room.number : `Room ${room.number}`
  const at = here.length === 1 ? 0 : here.findIndex((t) => t.tv_id === picked)
  const tv = here[at]
  const state = (t: RoomTv) => (asOf === null ? 'wait' : isOn(t, asOf) ? 'on' : 'off')
  const add = !restaurant && here.length < (area ? TVS_IN_AN_AREA : TVS_IN_A_ROOM) && (
    <button type="button" className={styles.button} onClick={onAdd}>
      Add another TV
    </button>
  )

  // ===== 1. More than one: which TV? ==========================================
  if (!tv)
    return (
      <FloatingWindow title={area ? `${place} TVs` : `The TVs in ${place}`} onClose={onClose}>
        <div className={own.list}>
          {here.map((t, i) => (
            <button key={t.tv_id} type="button" onClick={() => setPicked(t.tv_id)}>
              <Cut>{labels[i]}</Cut>
              <span className={own.state}>
                <span className={own.dot} data-on={state(t)} />
                {{ on: 'On', off: 'Off', wait: 'Checking…' }[state(t)]}
              </span>
            </button>
          ))}
        </div>
        <div className={styles.buttons}>
          <button type="button" className={styles.button} onClick={onClose}>
            Close
          </button>
          {add}
        </div>
      </FloatingWindow>
    )

  // "Restaurant TV 2"; "Bedroom, Room 101"; "The TV in Room 102".
  const called = area
    ? `${place} ${labels[at]}`
    : tv.name || here.length > 1
      ? `${labels[at]}, ${place}`
      : `The TV in ${place}`

  // ===== 2. Unpair, asked first ===============================================
  if (step === 'unpair')
    return (
      <ConfirmWindow
        title={
          area || tv.name || here.length > 1 ? `Unpair ${called}?` : `Unpair the TV in ${place}?`
        }
        why={`It stops showing ${restaurant ? 'your menu' : area ? 'this area' : 'this room'} and shows a new code instead.`}
        action="Unpair TV"
        doing="Unpairing…"
        danger
        run={async () => {
          const answer = await unpairTv(db, tv.tv_id)
          if (answer.problem === null) nudgeTvs(db, venue.id)
          return answer.problem
        }}
        onDone={() => {
          onChanged()
          onClose()
        }}
        onCancel={() => setStep('look')}
      />
    )

  // ===== 3. Its name ==========================================================
  const others = here.flatMap((t) => (t.name && t !== tv ? [t.name] : []))
  async function saveName() {
    if (busy || !tv) return
    const wrong = nameProblem(name, others)
    if (wrong) return setProblem(wrong)
    setBusy(true)
    setProblem(null)
    const answer = await nameTv(db, tv.tv_id, name.trim())
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onChanged()
    onClose()
  }
  if (step === 'name')
    return (
      <FloatingWindow
        title={called}
        why="A name tells the TVs in a room apart."
        busy={busy}
        onClose={() => setStep('look')}
      >
        <div className={own.place}>
          <TvName
            value={name}
            onChange={(next) => {
              setProblem(null)
              setName(next)
            }}
            tvs={tvs}
            taken={others}
          />
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
        </div>
        <div className={styles.buttons}>
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={() => setStep('look')}
          >
            Cancel
          </button>
          <button
            type="button"
            className={styles.go}
            disabled={busy}
            onClick={() => void saveName()}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </FloatingWindow>
    )

  // ===== 4. One TV ============================================================
  return (
    <FloatingWindow
      title={called}
      why={
        state(tv) === 'wait'
          ? 'Checking if it is on…'
          : state(tv) === 'on'
            ? `It is on. Paired ${ago(tv.paired_at)}.`
            : `It is off, or has no internet. ${tv.last_seen_at ? `Last on ${ago(tv.last_seen_at)}. ` : ''}Paired ${ago(tv.paired_at)}.`
      }
      onClose={onClose}
    >
      <div className={styles.buttons}>
        <button
          type="button"
          className={styles.button}
          onClick={here.length > 1 ? () => setPicked(null) : onClose}
        >
          {here.length > 1 ? 'Back' : 'Close'}
        </button>
        {!restaurant && !area && (
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              setName(tv.name ?? '')
              setProblem(null)
              setStep('name')
            }}
          >
            {tv.name ? 'Change its name' : 'Name this TV'}
          </button>
        )}
        {here.length === 1 && add}
        {canEdit && (
          <button type="button" className={styles.danger} onClick={() => setStep('unpair')}>
            Unpair TV
          </button>
        )}
      </div>
    </FloatingWindow>
  )
}
