// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * BookingForm.tsx: the floating window to make a booking, or change one
 * (BUILD B.2). The guest's name and WhatsApp number, the day they arrive,
 * how many nights, then a room free for exactly those nights.
 *
 * Why: Anthony, 2026-12-15: a booking holds the name and phone, the room
 * (the number is enough), when they arrive and when they leave; a booked or
 * occupied room is not offered. Rhema's "pick, never type": the usual days
 * and nights are one tap; up to 8 rooms are buttons, more are found by
 * typing the first figures.
 *
 * Never: offer a room the database says is taken for those nights (it
 * refuses one anyway); book twice for a double tap (the button waits).
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDays, compareRooms, dayWords, daysBetween, nightsWords } from '@amara/shared'
import { book, changeBooking, freeRooms, type Booking } from '@/lib/bookings/data'
import type { Room } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  rooms: Room[]
  today: string
  // A booking to change, or null for a new one.
  booking: Booking | null
  onSaved: (line: string) => void
  onClose: () => void
}

const NIGHTS = [1, 2, 3, 4, 5, 7]

// "today", "tomorrow", else "Thu 17 Dec", for the middle of a sentence.
export function arrivingWords(day: string, today: string): string {
  const words = dayWords(day, today)
  return ['Today', 'Tomorrow', 'Yesterday'].includes(words) ? words.toLowerCase() : words
}
const MAX_BUTTONS = 8

export function BookingForm({ db, venueId, rooms, today, booking, onSaved, onClose }: Props) {
  const [name, setName] = useState(booking?.guest_name ?? '')
  const [phone, setPhone] = useState(booking?.guest_phone ?? '')
  const [arrives, setArrives] = useState(booking?.arrives_on ?? today)
  const [otherDay, setOtherDay] = useState(
    !!booking && booking.arrives_on !== today && booking.arrives_on !== addDays(today, 1),
  )
  const startNights = booking ? daysBetween(booking.arrives_on, booking.leaves_on) : 1
  const [nights, setNights] = useState(String(startNights))
  const [otherNights, setOtherNights] = useState(!NIGHTS.includes(startNights))
  const [roomId, setRoomId] = useState<string | null>(booking?.room_id ?? null)
  const [typedRoom, setTypedRoom] = useState('')
  const [free, setFree] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const n = Number(nights)
  const nightsOk = Number.isInteger(n) && n >= 1 && n <= 365
  const dayOk =
    /^\d{4}-\d{2}-\d{2}$/.test(arrives) && (arrives >= today || arrives === booking?.arrives_on)
  const leaves = nightsOk && dayOk ? addDays(arrives, n) : null

  // Escape closes the window, as people expect.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, busy])

  // ===== 1. The rooms free for those nights ==================================
  useEffect(() => {
    if (!leaves) return
    let current = true
    void freeRooms(db, venueId, arrives, leaves).then((answer) => {
      if (!current) return
      if (answer.problem !== null) return setProblem(answer.problem)
      // The booking's own room is free for itself; the database checks again.
      setFree(booking ? [...new Set([...answer.data, booking.room_id])] : answer.data)
    })
    return () => {
      current = false
    }
  }, [db, venueId, arrives, leaves, booking])

  const offered = rooms
    .filter((r) => free?.includes(r.id))
    .sort((a, b) => compareRooms(a.number, b.number))
  const picked = offered.find((r) => r.id === roomId) ?? null

  // ===== 2. Save ==============================================================
  async function save(event: React.FormEvent) {
    event.preventDefault()
    const guest = name.trim().replace(/\s+/g, ' ')
    if (!guest) return setProblem('Please give the guest’s name.')
    if (!dayOk) return setProblem('Please pick the day they arrive, from today.')
    if (!nightsOk || !leaves) return setProblem('Please pick how many nights, from 1 to 365.')
    if (!picked) return setProblem('Please pick a room that is free for those nights.')
    setBusy(true)
    setProblem(null)
    const answers = { roomId: picked.id, name: guest, phone, arrives, leaves }
    const answer = booking
      ? await changeBooking(db, booking.id, answers)
      : await book(db, venueId, answers)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSaved(
      `${booking ? 'Booking changed' : 'Booked'}: ${guest}, ${picked.number}, arriving ${arrivingWords(arrives, today)}, ${nightsWords(arrives, leaves)}.`,
    )
  }

  const choice = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

  return (
    <div className={styles.backdrop} onClick={() => !busy && onClose()}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-form-title"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={save} noValidate>
          <h2 id="booking-form-title" className={styles.panelTitle}>
            {booking ? 'Change the booking' : 'New booking'}
          </h2>
          <label className={styles.label} htmlFor="booking-name">
            Guest’s name
          </label>
          <input
            id="booking-name"
            className={styles.field}
            value={name}
            maxLength={80}
            autoComplete="off"
            autoFocus
            onChange={(e) => {
              setName(e.target.value)
              setProblem(null)
            }}
          />
          <label className={styles.label} htmlFor="booking-phone">
            WhatsApp number (so we know them next time)
          </label>
          <input
            id="booking-phone"
            className={styles.field}
            value={phone}
            type="tel"
            inputMode="tel"
            maxLength={24}
            autoComplete="off"
            placeholder="0803 123 4567"
            onChange={(e) => setPhone(e.target.value)}
          />

          <span className={styles.label} id="booking-day">
            Arriving
          </span>
          <div className={styles.choices} role="radiogroup" aria-labelledby="booking-day">
            {[
              [today, 'Today'],
              [addDays(today, 1), 'Tomorrow'],
            ].map(([day, words]) => (
              <button
                key={day}
                type="button"
                role="radio"
                aria-checked={!otherDay && arrives === day}
                className={choice(!otherDay && arrives === day)}
                onClick={() => {
                  setOtherDay(false)
                  setArrives(day!)
                  setProblem(null)
                }}
              >
                {words}
              </button>
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={otherDay}
              className={choice(otherDay)}
              onClick={() => setOtherDay(true)}
            >
              Another day
            </button>
          </div>
          {otherDay && (
            <>
              <label className={styles.label} htmlFor="booking-arrives">
                The day they arrive
              </label>
              <input
                id="booking-arrives"
                className={styles.field}
                type="date"
                min={booking && booking.arrives_on < today ? booking.arrives_on : today}
                max={addDays(today, 730)}
                value={arrives}
                onChange={(e) => {
                  setArrives(e.target.value)
                  setProblem(null)
                }}
              />
            </>
          )}

          <span className={styles.label} id="booking-nights">
            Nights
          </span>
          <div className={styles.choices} role="radiogroup" aria-labelledby="booking-nights">
            {NIGHTS.map((count) => (
              <button
                key={count}
                type="button"
                role="radio"
                aria-checked={!otherNights && n === count}
                className={choice(!otherNights && n === count)}
                onClick={() => {
                  setOtherNights(false)
                  setNights(String(count))
                  setProblem(null)
                }}
              >
                {count}
              </button>
            ))}
            <button
              type="button"
              role="radio"
              aria-checked={otherNights}
              className={choice(otherNights)}
              onClick={() => setOtherNights(true)}
            >
              Other
            </button>
          </div>
          {otherNights && (
            <>
              <label className={styles.label} htmlFor="booking-nights-typed">
                How many nights
              </label>
              <input
                id="booking-nights-typed"
                className={styles.field}
                inputMode="numeric"
                value={nights}
                maxLength={3}
                onChange={(e) => {
                  setNights(e.target.value.replace(/\D/g, ''))
                  setProblem(null)
                }}
              />
            </>
          )}
          {leaves && (
            <p className={styles.quiet} aria-live="polite">
              Leaving {arrivingWords(leaves, today)}, {nightsWords(arrives, leaves)}.
            </p>
          )}

          <span className={styles.label} id="booking-room">
            Room
          </span>
          {free === null ? (
            <p className={styles.quiet}>Finding the free rooms…</p>
          ) : offered.length === 0 ? (
            <p className={styles.quiet}>No room is free for all of those nights.</p>
          ) : offered.length <= MAX_BUTTONS ? (
            <div className={styles.choices} role="radiogroup" aria-labelledby="booking-room">
              {offered.map((room) => (
                <button
                  key={room.id}
                  type="button"
                  role="radio"
                  aria-checked={roomId === room.id}
                  className={choice(roomId === room.id)}
                  onClick={() => {
                    setRoomId(room.id)
                    setProblem(null)
                  }}
                >
                  {room.number}
                </button>
              ))}
            </div>
          ) : (
            <>
              <input
                className={styles.field}
                aria-labelledby="booking-room"
                list="booking-rooms"
                value={typedRoom || picked?.number || ''}
                placeholder={`Type the room number (${offered.length} free)`}
                onChange={(e) => {
                  const typed = e.target.value
                  setTypedRoom(typed)
                  const match = offered.find(
                    (r) => r.number.toLowerCase() === typed.trim().toLowerCase(),
                  )
                  setRoomId(match?.id ?? null)
                  setProblem(null)
                }}
              />
              <datalist id="booking-rooms">
                {offered.map((room) => (
                  <option key={room.id} value={room.number} />
                ))}
              </datalist>
            </>
          )}

          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          <div className={styles.windowActions}>
            <button type="button" className={styles.link} disabled={busy} onClick={onClose}>
              {booking ? 'Keep it as it was' : 'Cancel'}
            </button>
            <button type="submit" className={styles.primary} disabled={busy}>
              {busy ? 'Saving…' : booking ? 'Save the change' : 'Book the room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
