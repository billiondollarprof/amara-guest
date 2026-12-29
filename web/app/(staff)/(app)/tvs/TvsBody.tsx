// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/TvsBody.tsx: the TVs screen's insides, also the TVs tab in Admin. The
 * form to pair one, then every room by floor: its TV on, its TV quiet, or
 * no TV. Tap a room with no TV to give it one; tap a TV to see or unpair it.
 *
 * Why: one look answers "which rooms still need a TV, and which TVs are off".
 *
 * Never: show another venue's TVs (room_tvs checks), or call a TV on when it
 * has not asked for anything lately.
 */
'use client'

import Link from 'next/link'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { compareRooms, placeWord } from '@amara/shared'
import { useNews, worthSaying } from '@/lib/net'
import { keptNow } from '@/lib/early/kept'
import { useVenue } from '@/lib/venues/context'
import { listRooms, type Room } from '@/lib/venues/data'
import { ago, isOn, roomTvs, type RoomTv } from '@/lib/venues/tvs'
import { Cut } from '@/lib/ui/Cut'
import { Pick } from '@/lib/ui/Pick'
import styles from '@/lib/ui/panels.module.css'
import { PairForm } from './PairForm'
import { TvWindow } from './TvWindow'
import own from './tvs.module.css'

type Shown = 'all' | 'on' | 'off' | 'none'

export function TvsBody() {
  const { db, venue, canEdit } = useVenue()
  const restaurant = venue.kind === 'restaurant'
  const words = placeWord(venue.kind)
  const [rooms, setRooms] = useState<Room[] | null>(() => keptNow<Room[]>('rooms', venue.id))
  const [tvs, setTvs] = useState<RoomTv[] | null>(() => keptNow<RoomTv[]>('tvs', venue.id))
  const [problem, setProblem] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [open, setOpen] = useState<Room | null>(null)
  const [shown, setShown] = useState<Shown>('all')
  const form = useRef<HTMLDivElement | null>(null)
  // The TV's QR code opens this page with its letters in the address.
  const scanned = (useSearchParams().get('code') ?? '').toUpperCase().replace(/[^A-Z]/g, '')

  // ===== 1. Load, and look again each minute ==================================
  // When the TVs were last fetched: nobody is called on or off before that.
  const [asOf, setAsOf] = useState<number | null>(null)
  const load = useCallback(async () => {
    const [r, t] = await Promise.all([listRooms(db, venue.id), roomTvs(db, venue.id)])
    if (r.problem === null) setRooms(r.data)
    if (t.problem === null) {
      setTvs(t.data)
      setAsOf(Date.now())
    }
    setProblem(r.problem ?? t.problem)
  }, [db, venue.id])
  useNews(load, 60_000)

  // ===== 2. By floor, in corridor order =======================================
  const byRoom = useMemo(() => new Map((tvs ?? []).map((t) => [t.room_id, t])), [tvs])
  const live = useMemo(
    () =>
      (rooms ?? []).filter((r) => !r.archived_at).sort((a, b) => compareRooms(a.number, b.number)),
    [rooms],
  )
  const stateOf = useCallback(
    (r: Room): Shown | 'wait' => {
      const tv = byRoom.get(r.id)
      if (!tv) return 'none'
      return asOf === null ? 'wait' : isOn(tv, asOf) ? 'on' : 'off'
    },
    [byRoom, asOf],
  )
  const floors = useMemo(() => {
    const groups = new Map<string, Room[]>()
    for (const r of live)
      if (shown === 'all' || stateOf(r) === shown)
        groups.set(r.floor ?? '', [...(groups.get(r.floor ?? '') ?? []), r])
    return [...groups].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : compareRooms(a, b)))
  }, [live, shown, stateOf])

  if (!canEdit) return null
  if (!rooms || !tvs)
    return problem ? (
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    ) : (
      <p className={styles.quiet}>Loading the TVs…</p>
    )

  if (live.length === 0)
    return (
      <section className={styles.panel} aria-label="Pair a TV">
        <h2 className={styles.panelTitle}>First, your {words}</h2>
        <p className={styles.quiet}>
          Each TV belongs to {restaurant ? 'a screen' : 'a room'}, so add your {words} first.
        </p>
        <Link className={styles.goTo} href="/rooms/">
          Add {words}
        </Link>
      </section>
    )

  const count = (which: Shown) => live.filter((r) => stateOf(r) === which).length
  const words4: Record<Shown, string> = {
    all: `All (${live.length})`,
    on: `On (${count('on')})`,
    off: `Off (${count('off')})`,
    none: `No TV (${count('none')})`,
  }
  const trouble = worthSaying(problem, true)

  function tap(room: Room) {
    if (byRoom.has(room.id)) return setOpen(room)
    setPicked(room.id)
    form.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  // ===== 3. The screen ========================================================
  return (
    <>
      <div ref={form} className={own.top}>
        <PairForm
          rooms={live}
          tvs={byRoom}
          scanned={scanned}
          picked={picked}
          onPick={setPicked}
          onPaired={() => void load()}
        />
      </div>
      <section className={styles.panel} aria-label="Your TVs">
        <h2 className={styles.panelTitle}>
          Your TVs ({live.length - count('none')} of {live.length})
        </h2>
        {trouble && (
          <p className={styles.problem} role="alert">
            {trouble}
          </p>
        )}
        <Pick
          label="Show"
          caption="Show"
          options={(['all', 'on', 'off', 'none'] as const).map((v) => ({
            value: v,
            label: words4[v],
          }))}
          value={shown}
          onPick={setShown}
        />
        {floors.length === 0 && (
          <p className={styles.quiet}>
            {shown === 'on'
              ? 'No TV is on.'
              : shown === 'off'
                ? 'No TV is off.'
                : 'Every one has a TV.'}
          </p>
        )}
        {floors.map(([floor, list]) => (
          <div key={floor}>
            <p className={styles.floor}>
              {floor
                ? restaurant
                  ? floor
                  : `Floor ${floor}`
                : restaurant
                  ? 'No area given'
                  : 'No floor given'}
            </p>
            <div className={`${styles.grid} ${own.tiles}`}>
              {list.map((room) => {
                const tv = byRoom.get(room.id)
                const state = stateOf(room)
                return (
                  <button
                    key={room.id}
                    type="button"
                    className={styles.room}
                    onClick={() => tap(room)}
                  >
                    <Cut className={styles.roomNumber}>{room.number}</Cut>
                    <span className={own.state}>
                      <span className={own.dot} data-on={state} />
                      <Cut>
                        {state === 'off'
                          ? tv?.last_seen_at
                            ? `Off, ${ago(tv.last_seen_at)}`
                            : 'Not on yet'
                          : { on: 'On', wait: 'Checking…', none: 'No TV', all: '' }[state]}
                      </Cut>
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>
      {open && byRoom.get(open.id) && (
        <TvWindow
          room={open}
          tv={byRoom.get(open.id)!}
          on={stateOf(open) === 'on'}
          onChanged={() => void load()}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
