// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * removed/RemovedPanel.tsx: what was removed at the venue, newest first in
 * each group, each with Put back.
 *
 * Groups: payments, bill charges and room types (hotel), dishes (restaurant), rooms or
 * screens and pictures (both). Removing only marks a row, so putting it back is the same
 * row, whole. After 30 days it leaves the list and the database deletes it
 * (request 34; a room a past stay points at is kept but cannot come back).
 *
 * Why: request 29 (Anthony, 2026-12-14).
 *
 * Never: show the list to front desk (putting back is admin access, and the
 * database refuses it); put a room back over a live room with its number
 * (the database refuses it and the screen says so).
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '@amara/shared'
import { listDishes, saveDish, type Dish } from '@/lib/menu/data'
import { removedPayments, restorePayment, type RemovedPayment } from '@/lib/stays/payments'
import { removedCharges, restoreCharge, type RemovedCharge } from '@/lib/stays/charges'
import { listAreas, listRooms, saveRoom, type Room, type Venue } from '@/lib/venues/data'
import { listRoomTypes, saveRoomType, type RoomType } from '@/lib/venues/roomTypes'
import { listPhotos, savePhoto, type Photo } from '@/lib/venues/photos'
import { daysLeft, daysLeftWords, KEEP_DAYS } from '@/lib/venues/removed'
import styles from '@/lib/ui/panels.module.css'
import own from './removed.module.css'
import { Cut } from '@/lib/ui/Cut'

type Props = { db: SupabaseClient; venue: Venue; canEdit: boolean }

type Line = {
  key: string
  what: string
  detail: string
  when: string
  back: () => Promise<string | null>
}

// Only what can still be put back: removed in the last 30 days.
const stillHere = (archivedAt: string | null) => !!archivedAt && daysLeft(archivedAt) > 0

const newestFirst = <T extends { archived_at: string | null }>(rows: T[]) =>
  rows
    .filter((r) => stillHere(r.archived_at))
    .sort((a, b) => (b.archived_at ?? '').localeCompare(a.archived_at ?? ''))

export function RemovedPanel({ db, venue, canEdit }: Props) {
  const hotel = venue.kind === 'hotel'
  const [rooms, setRooms] = useState<Room[]>([])
  const [types, setTypes] = useState<RoomType[]>([])
  const [dishes, setDishes] = useState<Dish[]>([])
  const [payments, setPayments] = useState<RemovedPayment[]>([])
  const [charges, setCharges] = useState<RemovedCharge[]>([])
  const [photos, setPhotos] = useState<Photo[]>([])
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [r, t, d, p, ph, c, a] = await Promise.all([
      listRooms(db, venue.id),
      hotel ? listRoomTypes(db, venue.id) : null,
      hotel ? null : listDishes(db, venue.id),
      hotel ? removedPayments(db, venue.id) : null,
      listPhotos(db, venue.id),
      hotel ? removedCharges(db, venue.id) : null,
      hotel ? listAreas(db, venue.id) : null,
    ])
    const first = [r, t, d, p, ph, c, a].find((a) => a && a.problem !== null)
    if (first?.problem) return setProblem(first.problem)
    setRooms([...(r.data ?? []), ...(a?.data ?? [])])
    setTypes(t?.data ?? [])
    setDishes(d?.data ?? [])
    setPayments(p?.data ?? [])
    setCharges(c?.data ?? [])
    setPhotos(ph.data ?? [])
    setLoaded(true)
  }, [db, venue.id, hotel])

  useEffect(() => {
    if (canEdit) void Promise.resolve().then(load)
  }, [load, canEdit])

  if (!canEdit)
    return (
      <p className={styles.quiet}>
        The Removed list is for those with admin access. Ask one of them to put anything back.
      </p>
    )
  if (problem && !loaded)
    return (
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    )
  if (!loaded) return <p className={styles.quiet}>Loading…</p>

  // ===== The groups ==========================================================
  const roomNumber = new Map(rooms.map((r) => [r.id, r.number]))
  const when = (iso: string) =>
    `${daysLeftWords(daysLeft(iso))}. Removed ${new Date(iso).toLocaleString('en-GB', {
      timeZone: venue.timezone,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })}`
  const answerOf = (a: { problem: string | null }) => a.problem
  const groups: { title: string; lines: Line[] }[] = []
  if (hotel)
    groups.push({
      title: 'Payments',
      lines: payments
        .filter((p) => stillHere(p.archived_at))
        .map((p) => ({
          key: p.id,
          what: `${formatPrice(p.amount_minor, venue.currency)} from ${p.guestName}`,
          detail: [p.roomId && roomNumber.get(p.roomId), p.purpose === 'extra' ? p.note : 'Room']
            .filter(Boolean)
            .join(' · '),
          when: when(p.archived_at),
          back: async () => answerOf(await restorePayment(db, p.id)),
        })),
    })
  if (hotel)
    groups.push({
      title: 'On guests’ bills',
      lines: newestFirst(charges).map((c) => ({
        key: c.id,
        what: `${c.what}, ${formatPrice(c.amount_minor, venue.currency)}`,
        detail: 'Back on the guest’s bill',
        when: when(c.archived_at),
        back: async () => answerOf(await restoreCharge(db, c.id)),
      })),
    })
  groups.push({
    title: hotel ? 'Rooms and areas' : 'Screens',
    lines: newestFirst(rooms).map((r) => ({
      key: r.id,
      what: r.number,
      detail: r.name ?? (r.floor ? `${hotel ? 'Floor' : 'Area'} ${r.floor}` : ''),
      when: when(r.archived_at!),
      back: async () => answerOf(await saveRoom(db, r.id, { archived_at: null })),
    })),
  })
  if (hotel)
    groups.push({
      title: 'Room types',
      lines: newestFirst(types).map((t) => ({
        key: t.id,
        what: t.name,
        detail:
          t.price_minor === null
            ? 'No price'
            : `${formatPrice(t.price_minor, venue.currency)} a night`,
        when: when(t.archived_at!),
        back: async () => answerOf(await saveRoomType(db, t.id, { archived_at: null })),
      })),
    })
  else
    groups.push({
      title: 'Dishes',
      lines: newestFirst(dishes).map((d) => ({
        key: d.id,
        what: d.name,
        detail: d.section,
        when: when(d.archived_at!),
        back: async () => answerOf(await saveDish(db, d.id, { archived_at: null })),
      })),
    })

  groups.push({
    title: 'Pictures',
    lines: newestFirst(photos.filter((ph) => ph.state === 'ready' && ph.label !== 'dish')).map(
      (ph) => ({
        key: ph.id,
        what: ph.title ?? 'A picture',
        detail: 'On the TVs',
        when: when(ph.archived_at!),
        back: async () => answerOf(await savePhoto(db, ph.id, { archived_at: null })),
      }),
    ),
  })

  async function putBack(line: Line) {
    setBusy(line.key)
    setProblem(null)
    setSaved(null)
    const wrong = await line.back()
    setBusy(null)
    if (wrong) return setProblem(`${line.what} could not go back. ${wrong}`)
    setSaved(`${line.what} is back.`)
    await load()
  }

  const total = groups.reduce((n, g) => n + g.lines.length, 0)
  return (
    <section className={styles.panel} aria-label="Removed">
      <h2 className={styles.panelTitle}>Removed ({total})</h2>
      {total === 0 && (
        <p className={styles.quiet}>
          Nothing removed. Whatever you remove shows here, ready to put back. People taken off the
          team are under Staff.
        </p>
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
      {groups
        .filter((g) => g.lines.length > 0)
        .map((g) => (
          <div key={g.title}>
            <p className={styles.floor}>{g.title}</p>
            <ul className={own.lines}>
              {g.lines.map((line) => (
                <li key={line.key} className={own.line}>
                  <span className={own.main}>
                    <Cut className={own.what}>{line.what}</Cut>
                    <span className={own.meta}>
                      {[line.detail, line.when].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <button
                    type="button"
                    className={own.back}
                    disabled={busy !== null}
                    aria-label={`Put back ${line.what}`}
                    onClick={() => void putBack(line)}
                  >
                    {busy === line.key ? 'Putting back…' : 'Put back'}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      <p className={own.note}>
        Anything removed stays here for {KEEP_DAYS} days, then it goes for good. The activity log
        keeps a line for every payment, with its amount.
      </p>
    </section>
  )
}
