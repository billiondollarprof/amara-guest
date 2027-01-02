// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * RoomsPanel.tsx: the venue's rooms, by floor, in corridor order. Tap one
 * to change it. Admin access also sees Add rooms; a hotel also sees its
 * room types and their prices.
 *
 * Why: guests, TVs and requests all belong to a room, so every room the
 * hotel has must be here, named the way the hotel names it.
 *
 * Never: show another venue's rooms (RLS), or hide that a room is archived.
 */
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { compareRooms, placeWord } from '@amara/shared'
import { listRooms, type Room, type VenueKind } from '@/lib/venues/data'
import { listRoomTypes, type RoomType } from '@/lib/venues/roomTypes'
import { roomTvs, type RoomTv } from '@/lib/venues/tvs'
import { AddRooms } from './AddRooms'
import { RoomTypes } from './RoomTypes'
import { RoomWindow } from './RoomWindow'
import styles from '@/lib/ui/panels.module.css'
import { keptNow } from '@/lib/early/kept'
import { Cut } from '@/lib/ui/Cut'

type Props = {
  db: SupabaseClient
  venueId: string
  kind: VenueKind
  currency: string
  canEdit: boolean
  canPair: boolean
}

export function RoomsPanel({ db, venueId, kind, currency, canEdit, canPair }: Props) {
  const word = placeWord(kind)
  const [rooms, setRooms] = useState<Room[] | null>(() => keptNow<Room[]>('rooms', venueId))
  const [problem, setProblem] = useState<string | null>(null)
  const [open, setOpen] = useState<Room | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [tvs, setTvs] = useState<Map<string, RoomTv>>(
    () => new Map((keptNow<RoomTv[]>('tvs', venueId) ?? []).map((t) => [t.room_id, t])),
  )
  const [types, setTypes] = useState<RoomType[]>(() => keptNow<RoomType[]>('types', venueId) ?? [])
  const hotel = kind === 'hotel'

  // ===== 1. Load =============================================================
  const loadTvs = useCallback(async () => {
    const answer = await roomTvs(db, venueId)
    if (answer.problem === null) setTvs(new Map(answer.data.map((t) => [t.room_id, t])))
  }, [db, venueId])

  const load = useCallback(async () => {
    const [answer, typed] = await Promise.all([
      listRooms(db, venueId),
      hotel ? listRoomTypes(db, venueId) : Promise.resolve(null),
    ])
    if (answer.problem !== null) setProblem(answer.problem)
    else setRooms(answer.data)
    if (typed && typed.problem === null) setTypes(typed.data)
    await loadTvs()
  }, [db, venueId, hotel, loadTvs])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  // ===== 2. Group by floor, in corridor order ===============================
  const live = useMemo(() => (rooms ?? []).filter((r) => !r.archived_at), [rooms])
  const archived = useMemo(() => (rooms ?? []).filter((r) => r.archived_at), [rooms])
  const floors = useMemo(
    () => [...new Set(live.map((r) => r.floor).filter((f): f is string => !!f))].sort(compareRooms),
    [live],
  )
  const groups = useMemo(() => {
    const byFloor = new Map<string, Room[]>()
    for (const room of showArchived ? archived : live) {
      const key = room.floor ?? ''
      byFloor.set(key, [...(byFloor.get(key) ?? []), room])
    }
    return [...byFloor.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : compareRooms(a, b)))
      .map(
        ([floor, list]) => [floor, list.sort((x, y) => compareRooms(x.number, y.number))] as const,
      )
  }, [live, archived, showArchived])

  const typeName = useMemo(() => new Map(types.map((t) => [t.id, t.name])), [types])
  const inUse = useMemo(() => {
    const count = new Map<string, number>()
    for (const r of live)
      if (r.room_type_id) count.set(r.room_type_id, (count.get(r.room_type_id) ?? 0) + 1)
    return count
  }, [live])

  // ===== 3. Keep the list in step with saves ================================
  const typeChanged = (type: RoomType) =>
    setTypes((now) =>
      now.some((t) => t.id === type.id)
        ? now.map((t) => (t.id === type.id ? type : t))
        : [...now, type],
    )
  const added = (more: Room[]) => setRooms((now) => [...(now ?? []), ...more])
  const saved = (room: Room) => {
    setRooms((now) => (now ?? []).map((r) => (r.id === room.id ? room : r)))
    // Archiving frees the room's TV in the database, so look again.
    void loadTvs()
  }

  if (problem && !rooms)
    return (
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    )
  if (!rooms) return <p className={styles.quiet}>Loading {word}…</p>

  return (
    <>
      {canEdit && (
        <AddRooms
          db={db}
          venueId={venueId}
          kind={kind}
          floors={floors}
          types={types}
          currency={currency}
          onAdded={added}
          onTypeAdded={typeChanged}
        />
      )}
      {hotel && (
        <RoomTypes
          db={db}
          venueId={venueId}
          currency={currency}
          canEdit={canEdit}
          types={types}
          inUse={inUse}
          onChanged={typeChanged}
        />
      )}
      <section className={styles.panel} aria-label={`Your ${word}`}>
        <h2 className={styles.panelTitle}>
          {showArchived ? `Archived ${word}` : `Your ${word}`} (
          {showArchived ? archived.length : live.length})
        </h2>
        {groups.length === 0 && (
          <p className={styles.quiet}>
            {showArchived
              ? `No archived ${word}.`
              : canEdit
                ? `No ${word} yet. Add them above.`
                : `No ${word} yet. Someone with admin access adds them.`}
          </p>
        )}
        {groups.map(([floor, list]) => (
          <div key={floor}>
            <p className={styles.floor}>
              {kind === 'restaurant'
                ? floor || 'No area given'
                : floor
                  ? `Floor ${floor}`
                  : 'No floor given'}
            </p>
            <div className={styles.grid}>
              {list.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  className={styles.room}
                  onClick={() => setOpen(room)}
                >
                  <Cut className={styles.roomNumber}>{room.number}</Cut>
                  {room.name && <Cut className={styles.roomName}>{room.name}</Cut>}
                  {room.room_type_id && typeName.has(room.room_type_id) && (
                    <Cut className={styles.roomName}>{typeName.get(room.room_type_id)}</Cut>
                  )}
                  {!hotel && tvs.has(room.id) && <Cut className={styles.roomName}>TV paired</Cut>}
                </button>
              ))}
            </div>
          </div>
        ))}
        {(archived.length > 0 || showArchived) && (
          <button
            type="button"
            className={styles.link}
            onClick={() => setShowArchived(!showArchived)}
          >
            {showArchived ? `Back to your ${word}` : `See archived ${word} (${archived.length})`}
          </button>
        )}
      </section>
      {open && (
        <RoomWindow
          db={db}
          room={open}
          venueId={venueId}
          tv={tvs.get(open.id) ?? null}
          onTvChanged={() => void loadTvs()}
          word={placeWord(kind, false)}
          kind={kind}
          types={types}
          canEdit={canEdit}
          canPair={canPair}
          onSaved={saved}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
