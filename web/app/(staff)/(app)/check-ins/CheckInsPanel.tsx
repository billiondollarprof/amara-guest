// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * CheckInsPanel.tsx: Check-Ins in two tabs. Rooms: every room, by floor,
 * showing who is in it and who is booked for tonight. Tap a free room to
 * check a guest in; a booked one to check its guest in from the booking;
 * one with a guest to check out. Bookings: arriving today, then the rest,
 * and New booking (BUILD B.2). The tab is kept in the address (#bookings).
 * At a hotel each booking shows its money (Booked, unpaid; Part paid;
 * Paid; Expired), on its room too (BOOKINGS-AND-BILLS.md section 3).
 *
 * Why: the front desk works from the rooms, the way they think of the
 * building. The TV in each room greets whoever is checked in here.
 *
 * Never: show archived rooms here, or another venue's guests (RLS).
 */
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  bookedTonight,
  checkedInLine,
  compareRooms,
  dayIn,
  groupBookings,
  placeWord,
  visitWords,
} from '@amara/shared'
import { bookingsByIds, listBookings, type Booking } from '@/lib/bookings/data'
import { bookingStates, moneyWord, paidNow, type BookingState } from '@/lib/bookings/money'
import { openStays, type CheckedIn, type OpenStay } from '@/lib/stays/data'
import { listRooms, type Room, type Venue } from '@/lib/venues/data'
import { StayWindow } from './StayWindow'
import { BookingForm } from './BookingForm'
import { BookingWindow } from './BookingWindow'
import { BookingsTab } from './BookingsTab'
import styles from '@/lib/ui/panels.module.css'
import own from './stays.module.css'
import { keptNow } from '@/lib/early/kept'
import { Cut } from '@/lib/ui/Cut'

// On a booked room's tile: Booked, unpaid, or Booked, paid (part or all).
function roomWord(state: BookingState | undefined): string {
  const word = moneyWord(state)
  return word === 'Paid' || word === 'Part paid' ? 'Booked, paid' : word
}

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
  const [bookings, setBookings] = useState<Booking[]>([])
  const [states, setStates] = useState<Map<string, BookingState>>(new Map())
  const hotel = kind === 'hotel'
  const [tab, setTab] = useState<'rooms' | 'bookings'>('rooms')
  // The booking open in its window, and the form (a booking to change, or
  // null for a new one; undefined when the form is shut).
  const [openBooking, setOpenBooking] = useState<Booking | null>(null)
  const [form, setForm] = useState<Booking | null | undefined>(undefined)
  // The venue's own today, YYYY-MM-DD.
  const today = dayIn(new Date(), venue.timezone)

  // ===== 1. Load the rooms, who is in them and the bookings =================
  const load = useCallback(async () => {
    const [r, s, b, m] = await Promise.all([
      listRooms(db, venueId),
      openStays(db, venueId),
      listBookings(db, venueId, dayIn(new Date(), venue.timezone)),
      hotel ? bookingStates(db, venueId) : Promise.resolve({ data: new Map(), problem: null }),
    ])
    const wrong = r.problem ?? s.problem ?? b.problem ?? m.problem
    if (wrong) return setProblem(wrong)
    // Expired bookings with money on them stay listed until released.
    const money = (m.data ?? new Map()) as Map<string, BookingState>
    const expiredIds = [...money.values()]
      .filter((x) => x.expired && paidNow(x) > 0)
      .map((x) => x.booking_id)
    const old = await bookingsByIds(db, venueId, expiredIds)
    if (old.problem !== null) return setProblem(old.problem)
    setProblem(null)
    setRooms((r.data ?? []).filter((room) => !room.archived_at))
    setStays(s.data ?? [])
    setBookings([...(b.data ?? []), ...old.data])
    setStates(money)
  }, [db, venueId, venue.timezone, hotel])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  // The tab, kept in the address, so a refresh stays on it.
  useEffect(() => {
    if (location.hash === '#bookings') void Promise.resolve().then(() => setTab('bookings'))
  }, [])

  function choose(next: 'rooms' | 'bookings') {
    setTab(next)
    setSaved(null)
    history.replaceState(null, '', next === 'bookings' ? '#bookings' : location.pathname)
  }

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
    setOpenBooking(null)
    setSaved(line)
    setStays(change)
    void load()
  }

  // A guest checked in, from the room or from their booking.
  const arrived = (room: Room, name: string, d: CheckedIn, phone: string | null = null) =>
    done(checkedInLine(name, room.number, d.visit_number), (now) => [
      ...now,
      {
        id: d.stay_id,
        room_id: room.id,
        visit_number: d.visit_number,
        checked_in_at: new Date().toISOString(),
        expected_checkout: null,
        night_price_minor: null,
        discount_kind: null,
        discount_value: null,
        discount_note: null,
        guest: { name, phone, gold_since: d.gold ? new Date().toISOString() : null },
      },
    ])

  const numberOf = (roomId: string) => rooms.find((r) => r.id === roomId)?.number ?? ''
  const dueCount = groupBookings(bookings, today).due.length

  return (
    <>
      <div className={own.tabs} role="tablist" aria-label="Check-Ins">
        <button
          type="button"
          role="tab"
          id="tab-rooms"
          aria-selected={tab === 'rooms'}
          aria-controls="panel-check-ins"
          className={`${own.tab} ${tab === 'rooms' ? own.tabOn : ''}`}
          onClick={() => choose('rooms')}
        >
          Rooms
        </button>
        <button
          type="button"
          role="tab"
          id="tab-bookings"
          aria-selected={tab === 'bookings'}
          aria-controls="panel-check-ins"
          className={`${own.tab} ${tab === 'bookings' ? own.tabOn : ''}`}
          onClick={() => choose('bookings')}
        >
          Bookings{dueCount > 0 ? ` (${dueCount})` : ''}
        </button>
      </div>
      <div id="panel-check-ins" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'bookings' ? (
          <>
            {saved && (
              <p className={styles.saved} role="status">
                {saved}
              </p>
            )}
            <BookingsTab
              bookings={bookings}
              states={states}
              showMoney={hotel}
              roomNumber={numberOf}
              today={today}
              canDesk={canDesk}
              onNew={() => {
                setSaved(null)
                setForm(null)
              }}
              onOpen={(b) => {
                setSaved(null)
                setOpenBooking(b)
              }}
            />
          </>
        ) : (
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
                    const booked = stay ? null : bookedTonight(bookings, room.id, today)
                    return (
                      <button
                        key={room.id}
                        type="button"
                        className={`${styles.room} ${own.card} ${stay ? own.occupied : ''} ${booked ? own.booked : ''}`}
                        disabled={!canDesk}
                        onClick={() => {
                          setSaved(null)
                          if (booked) setOpenBooking(booked)
                          else setOpen(room)
                        }}
                      >
                        <Cut className={styles.roomNumber}>{room.number}</Cut>
                        {stay ? (
                          <>
                            <Cut className={own.guest}>{stay.guest.name}</Cut>
                            <span className={own.visit}>
                              {stay.guest.gold_since ? 'Gold List' : visitWords(stay.visit_number)}
                            </span>
                          </>
                        ) : booked ? (
                          <>
                            <Cut className={own.guest}>{booked.guest_name}</Cut>
                            <span className={own.bookedWord}>
                              {hotel ? roomWord(states.get(booked.id)) : 'Booked'}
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
        )}
      </div>
      {open && (
        <StayWindow
          db={db}
          venue={venue}
          room={open}
          stay={byRoom.get(open.id) ?? null}
          onCheckedIn={(name, d) => arrived(open, name, d)}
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
      {openBooking && (
        <BookingWindow
          db={db}
          venue={venue}
          booking={openBooking}
          state={states.get(openBooking.id)}
          roomNumber={numberOf(openBooking.room_id)}
          today={today}
          canDesk={canDesk}
          onCheckedIn={(d) => {
            const room = rooms.find((r) => r.id === openBooking.room_id)
            if (room) arrived(room, openBooking.guest_name, d, openBooking.guest_phone)
          }}
          onTransferred={(name, phone, d) => {
            const room = rooms.find((r) => r.id === openBooking.room_id)
            setBookings((now) => now.filter((b) => b.id !== openBooking.id))
            if (room) arrived(room, name, d, phone)
          }}
          onMoney={(line, released) => {
            setOpenBooking(null)
            setSaved(line)
            if (released) setBookings((now) => now.filter((b) => b.id !== openBooking.id))
            void load()
          }}
          onChange={() => {
            setForm(openBooking)
            setOpenBooking(null)
          }}
          onCancelled={() => {
            setOpenBooking(null)
            setSaved(`${openBooking.guest_name}’s booking is cancelled.`)
            setBookings((now) => now.filter((b) => b.id !== openBooking.id))
            void load()
          }}
          onClose={() => {
            setOpenBooking(null)
            void load()
          }}
        />
      )}
      {form !== undefined && (
        <BookingForm
          db={db}
          venueId={venueId}
          rooms={rooms}
          today={today}
          booking={form}
          onSaved={(line) => {
            setForm(undefined)
            setSaved(line)
            void load()
          }}
          onClose={() => setForm(undefined)}
        />
      )}
    </>
  )
}
