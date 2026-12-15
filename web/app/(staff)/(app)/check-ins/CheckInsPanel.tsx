// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * CheckInsPanel.tsx: every room, by floor, showing who is in it. Tap a
 * free room to check a guest in; tap a room with a guest to check out.
 *
 * Why: the front desk works from the rooms, the way they think of the
 * building. The TV in each room greets whoever is checked in here.
 *
 * Never: show archived rooms here, or another venue's guests (RLS).
 */
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { checkedInLine, compareRooms, placeWord, visitWords } from '@amara/shared'
import { openStays, type OpenStay } from '@/lib/stays/data'
import { listRooms, type Room, type Venue } from '@/lib/venues/data'
import { StayWindow } from './StayWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './stays.module.css'
import { keptNow } from '@/lib/early/kept'

// canDesk: false for a supervisor without admin access, who looks only.
type Props = { db: SupabaseClient; venue: Venue; canDesk?: boolean }

export function CheckInsPanel({ db, venue, canDesk = true }: Props) {
  const venueId = venue.id
  const kind = venue.kind
  const word = placeWord(kind)
  // What was loaded already shows at once; a fresh copy follows.
  const [rooms, setRooms] = useState<Room[] | null>(() => {
    const early = keptNow<Room[]>('rooms', venueId)
    return early && keptNow('stays', venueId) ? early.filter((room) => !room.archived_at) : null
  })
  const [stays, setStays] = useState<OpenStay[]>(() => keptNow<OpenStay[]>('stays', venueId) ?? [])
  const [problem, setProblem] = useState<string | null>(null)
  const [open, setOpen] = useState<Room | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  // ===== 1. Load the rooms and who is in them ===============================
  const load = useCallback(async () => {
    const [r, s] = await Promise.all([listRooms(db, venueId), openStays(db, venueId)])
    if (r.problem !== null) return setProblem(r.problem)
    if (s.problem !== null) return setProblem(s.problem)
    setProblem(null)
    setRooms(r.data.filter((room) => !room.archived_at))
    setStays(s.data)
  }, [db, venueId])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  // ===== 2. Group by floor, in corridor order ===============================
  const byRoom = useMemo(() => new Map(stays.map((s) => [s.room_id, s])), [stays])
  const groups = useMemo(() => {
    const byFloor = new Map<string, Room[]>()
    for (const room of rooms ?? []) {
      const key = room.floor ?? ''
      byFloor.set(key, [...(byFloor.get(key) ?? []), room])
    }
    return [...byFloor.entries()]
      .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : compareRooms(a, b)))
      .map(([f, list]) => [f, list.sort((x, y) => compareRooms(x.number, y.number))] as const)
  }, [rooms])

  if (problem && !rooms)
    return (
      <p className={styles.problem} role="alert">
        {problem}{' '}
        <button type="button" className={styles.link} onClick={() => void load()}>
          Try again
        </button>
      </p>
    )
  if (!rooms) return <p className={styles.quiet}>Loading {word}…</p>

  // ===== 3. After a check in or out ========================================
  // The room changes at once, then a reload confirms it from the database.
  const done = (line: string, change: (now: OpenStay[]) => OpenStay[]) => {
    setOpen(null)
    setSaved(line)
    setStays(change)
    void load()
  }

  return (
    <>
      <section className={styles.panel} aria-label="Check-Ins">
        <h2 className={styles.panelTitle}>
          {stays.length} of {rooms.length} {word} in use
        </h2>
        {!canDesk && (
          <p className={styles.quiet}>
            You can see every room and who is in it. Front desk, or someone with admin access,
            checks guests in and out.
          </p>
        )}
        {saved && (
          <p className={styles.saved} role="status">
            {saved}
          </p>
        )}
        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
        {rooms.length === 0 && (
          <p className={styles.quiet}>
            No {word} yet. Add them on the {word} tab first.
          </p>
        )}
        {groups.map(([floor, list]) => (
          <div key={floor}>
            <p className={styles.floor}>{floor ? `Floor ${floor}` : 'No floor given'}</p>
            <div className={styles.grid}>
              {list.map((room) => {
                const stay = byRoom.get(room.id)
                return (
                  <button
                    key={room.id}
                    type="button"
                    className={`${styles.room} ${own.card} ${stay ? own.occupied : ''}`}
                    disabled={!canDesk}
                    onClick={() => {
                      setSaved(null)
                      setOpen(room)
                    }}
                  >
                    <span className={styles.roomNumber}>{room.number}</span>
                    {stay ? (
                      <>
                        <span className={own.guest}>{stay.guest.name}</span>
                        <span className={own.visit}>
                          {stay.guest.gold_since ? 'Gold List' : visitWords(stay.visit_number)}
                        </span>
                      </>
                    ) : (
                      <span className={own.free}>Free</span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </section>
      {open && (
        <StayWindow
          db={db}
          venue={venue}
          room={open}
          stay={byRoom.get(open.id) ?? null}
          onCheckedIn={(name, d) =>
            done(checkedInLine(name, open.number, d.visit_number), (now) => [
              ...now,
              {
                id: d.stay_id,
                room_id: open.id,
                visit_number: d.visit_number,
                checked_in_at: new Date().toISOString(),
                expected_checkout: null,
                night_price_minor: null,
                guest: { name, phone: null, gold_since: d.gold ? new Date().toISOString() : null },
              },
            ])
          }
          onCheckedOut={(name) =>
            done(`${name} has checked out of ${open.number}.`, (now) =>
              now.filter((s) => s.room_id !== open.id),
            )
          }
          onClose={() => {
            // Another desk may have changed this room meanwhile: look again.
            setOpen(null)
            void load()
          }}
        />
      )}
    </>
  )
}
