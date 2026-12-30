// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/TvsBody.tsx: the TVs screen's insides, also the TVs tab in Admin. The
 * form to pair one, then every room by floor: its TV on, its TV quiet, or
 * no TV. Tap a room with no TV to give it one; tap a TV to see, name or unpair
 * it. A room may have more than one.
 *
 * A hotel has two parts: Rooms, and Areas (the restaurant, the gym). Anthony,
 * 2026-12-30: "the system doesn't have to ask you if it's a room or an area".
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
import { AREA_SHOWS, USUAL_AREAS, compareRooms, placeWord } from '@amara/shared'
import { useNews, worthSaying } from '@/lib/net'
import { keptNow } from '@/lib/early/kept'
import { useVenue } from '@/lib/venues/context'
import { listAreas, listRooms, type Room } from '@/lib/venues/data'
import { ago, isOn, roomTvs, tvsByRoom, type RoomTv } from '@/lib/venues/tvs'
import { Cut } from '@/lib/ui/Cut'
import { Pick } from '@/lib/ui/Pick'
import styles from '@/lib/ui/panels.module.css'
import { AreaWindow } from './AreaWindow'
import { PairForm } from './PairForm'
import { TvWindow } from './TvWindow'
import own from './tvs.module.css'

type Shown = 'all' | 'on' | 'off' | 'none'

// What a room's tile says about its TVs.
function tileWords(here: RoomTv[], state: Shown | 'wait', asOf: number | null): string {
  if (state === 'none') return 'No TV'
  if (state === 'wait' || asOf === null) return 'Checking…'
  const off = here.filter((t) => !isOn(t, asOf))
  if (here.length > 1)
    return off.length === 0
      ? `${here.length} TVs, on`
      : off.length === here.length
        ? `${here.length} TVs, off`
        : `${here.length} TVs, ${off.length} off`
  if (off.length === 0) return 'On'
  return off[0]!.last_seen_at ? `Off, ${ago(off[0]!.last_seen_at)}` : 'Not on yet'
}

// The usual areas are on the screen before the hotel has touched one. Its row
// in the database comes with its first TV (wantArea in PairForm).
export const notYet = (r: Room) => r.id.startsWith('usual-')
function withUsual(made: Room[]): Room[] {
  const live = made.filter((r) => !r.archived_at)
  const usual = USUAL_AREAS.map(
    ({ kind, name }): Room =>
      live.find((r) => r.area === kind && r.number === name) ?? {
        id: `usual-${kind}`,
        number: name,
        floor: null,
        name: null,
        room_type_id: null,
        archived_at: null,
        area: kind,
      },
  )
  const own = live.filter((r) => !usual.includes(r))
  return [...usual, ...own.sort((a, b) => compareRooms(a.number, b.number))]
}

export function TvsBody() {
  const { db, venue, canEdit, canPair } = useVenue()
  const restaurant = venue.kind === 'restaurant'
  const [part, setPart] = useState<'rooms' | 'areas'>('rooms')
  const areas = part === 'areas'
  const words = placeWord(venue.kind)
  const [rooms, setRooms] = useState<Room[] | null>(() => keptNow<Room[]>('rooms', venue.id))
  const [made, setMade] = useState<Room[] | null>(() => keptNow<Room[]>('areas', venue.id))
  const [naming, setNaming] = useState(false)
  const [tvs, setTvs] = useState<RoomTv[] | null>(() => keptNow<RoomTv[]>('tvs', venue.id))
  const [problem, setProblem] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<Room | null>(null)
  const [shown, setShown] = useState<Shown>('all')
  const form = useRef<HTMLDivElement | null>(null)
  // The TV's QR code opens this page with its letters in the address.
  const scanned = (useSearchParams().get('code') ?? '').toUpperCase().replace(/[^A-Z]/g, '')

  // ===== 1. Load, and look again each minute ==================================
  // When the TVs were last fetched: nobody is called on or off before that.
  const [asOf, setAsOf] = useState<number | null>(null)
  const load = useCallback(async () => {
    const [r, a, t] = await Promise.all([
      listRooms(db, venue.id),
      restaurant ? null : listAreas(db, venue.id),
      roomTvs(db, venue.id),
    ])
    if (a?.data) setMade(a.data)
    if (r.problem === null) setRooms(r.data)
    if (t.problem === null) {
      setTvs(t.data)
      setAsOf(Date.now())
    }
    setProblem(r.problem ?? t.problem)
  }, [db, venue.id, restaurant])
  useNews(load, 60_000)

  // ===== 2. By floor, in corridor order =======================================
  const byRoom = useMemo(() => tvsByRoom(tvs ?? []), [tvs])
  const live = useMemo(
    () =>
      areas
        ? withUsual(made ?? [])
        : (rooms ?? [])
            .filter((r) => !r.archived_at)
            .sort((a, b) => compareRooms(a.number, b.number)),
    [rooms, made, areas],
  )
  const stateOf = useCallback(
    (r: Room): Shown | 'wait' => {
      const here = byRoom.get(r.id)
      if (!here) return 'none'
      // One TV that is off is worth seeing, so the room then says off.
      return asOf === null ? 'wait' : here.every((t) => isOn(t, asOf)) ? 'on' : 'off'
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

  // The TV's square code opens this page for whoever scans it.
  if (!canPair)
    return (
      <section className={styles.panel} aria-label="Pair a TV">
        <h2 className={styles.panelTitle}>Pairing a TV is not in your access</h2>
        <p className={styles.quiet}>
          The front desk or an admin can pair it. An admin can also turn on Pair TVs for you, in
          Team.
        </p>
        <Link className={styles.goTo} href="/home/">
          Go to Home
        </Link>
      </section>
    )
  if (!rooms || !tvs)
    return problem ? (
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    ) : (
      <p className={styles.quiet}>Loading the TVs…</p>
    )

  const parts = !restaurant && (
    <div className={own.parts} role="tablist" aria-label="Rooms or areas">
      {(['rooms', 'areas'] as const).map((p) => (
        <button
          key={p}
          type="button"
          role="tab"
          aria-selected={part === p}
          onClick={() => {
            setPart(p)
            setPicked(null)
            setAdding(false)
            setShown('all')
          }}
        >
          {p === 'rooms' ? 'Rooms' : 'Areas'}
        </button>
      ))}
    </div>
  )

  if (live.length === 0)
    return (
      <>
        {parts}
        <section className={styles.panel} aria-label="Pair a TV">
          <h2 className={styles.panelTitle}>First, your {words}</h2>
          <p className={styles.quiet}>
            Each TV belongs to {restaurant ? 'a screen' : 'a room'}, so{' '}
            {canEdit ? `add your ${words} first.` : `an admin adds your ${words} first.`}
          </p>
          {canEdit && (
            <Link className={styles.goTo} href="/rooms/">
              Add {words}
            </Link>
          )}
        </section>
      </>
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
    pick(room)
  }
  function pick(room: Room, another = false) {
    setPicked(room.id)
    setAdding(another)
    form.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  // ===== 3. The screen ========================================================
  return (
    <>
      {parts}
      <div ref={form} className={own.top}>
        <PairForm
          key={part}
          areas={areas}
          rooms={live}
          tvs={byRoom}
          scanned={scanned}
          picked={picked}
          adding={adding}
          onPick={(id) => {
            setPicked(id)
            setAdding(false)
          }}
          onPaired={() => void load()}
        />
      </div>
      <section className={styles.panel} aria-label="Your TVs">
        <h2 className={styles.panelTitle}>
          {areas ? 'Areas' : restaurant ? 'Screens' : 'Rooms'} with a TV (
          {live.length - count('none')} of {live.length})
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
              {areas
                ? 'Around the hotel'
                : floor
                  ? restaurant
                    ? floor
                    : `Floor ${floor}`
                  : restaurant
                    ? 'No area given'
                    : 'No floor given'}
            </p>
            <div className={`${styles.grid} ${own.tiles}`}>
              {list.map((room) => {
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
                      <Cut>{tileWords(byRoom.get(room.id) ?? [], state, asOf)}</Cut>
                    </span>
                    {room.area && <span className={own.shows}>{AREA_SHOWS[room.area]}</span>}
                  </button>
                )
              })}
              {areas && canEdit && shown === 'all' && (
                <button
                  type="button"
                  className={`${styles.room} ${own.more}`}
                  onClick={() => setNaming(true)}
                >
                  Add an area
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
      {naming && (
        <AreaWindow
          onMade={async (id) => {
            await load()
            setPicked(id)
            form.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
          }}
          onClose={() => setNaming(false)}
        />
      )}
      {open && byRoom.get(open.id) && (
        <TvWindow
          room={open}
          here={byRoom.get(open.id)!}
          tvs={tvs}
          asOf={asOf}
          onAdd={() => {
            setOpen(null)
            pick(open, true)
          }}
          onChanged={() => void load()}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
