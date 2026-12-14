// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * RoomsPanel.tsx: the venue's rooms, by floor, in corridor order. Tap one
 * to change it. Owners and managers also see Add rooms.
 *
 * Why: Rooms is where a TV is paired later (BUILD 2.4), so every room the
 * hotel has must be here, named the way the hotel names it.
 *
 * Never: show another venue's rooms (RLS), or hide that a room is archived.
 */
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { compareRooms, placeWord } from '@amara/shared'
import { listRooms, type Room, type VenueKind } from '@/lib/venues/data'
import { roomTvs, type RoomTv } from '@/lib/venues/tvs'
import { AddRooms } from './AddRooms'
import { RoomWindow } from './RoomWindow'
import styles from '@/lib/ui/panels.module.css'

type Props = { db: SupabaseClient; venueId: string; kind: VenueKind; canEdit: boolean }

export function RoomsPanel({ db, venueId, kind, canEdit }: Props) {
  const word = placeWord(kind)
  const [rooms, setRooms] = useState<Room[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [open, setOpen] = useState<Room | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const [tvs, setTvs] = useState<Map<string, RoomTv>>(new Map())

  // ===== 1. Load =============================================================
  const loadTvs = useCallback(async () => {
    const answer = await roomTvs(db, venueId)
    if (answer.problem === null) setTvs(new Map(answer.data.map((t) => [t.room_id, t])))
  }, [db, venueId])

  const load = useCallback(async () => {
    const answer = await listRooms(db, venueId)
    if (answer.problem !== null) setProblem(answer.problem)
    else setRooms(answer.data)
    await loadTvs()
  }, [db, venueId, loadTvs])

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

  // ===== 3. Keep the list in step with saves ================================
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
        <AddRooms db={db} venueId={venueId} kind={kind} floors={floors} onAdded={added} />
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
                : `No ${word} yet. The owner, a manager or a supervisor adds them.`}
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
                  <span className={styles.roomNumber}>{room.number}</span>
                  {room.name && <span className={styles.roomName}>{room.name}</span>}
                  {tvs.has(room.id) && <span className={styles.roomName}>TV paired</span>}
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
          canEdit={canEdit}
          onSaved={saved}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
