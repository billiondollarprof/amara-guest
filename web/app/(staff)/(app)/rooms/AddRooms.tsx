// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * AddRooms.tsx: add one room, or a run of them ("from 101 to 120"), with
 * the floor picked from the floors already there or typed once.
 *
 * Why: a hotel should be set up in a minute. A run of 20 rooms is one tap.
 * A restaurant adds its screens one at a time, each named for where it
 * hangs, with an area in place of a floor.
 *
 * Never: add rooms twice for one tap (the button waits for the save).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanRoomNumber, placeWord, roomRange } from '@amara/shared'
import { addRooms, type Room, type VenueKind } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  kind: VenueKind
  floors: string[]
  onAdded: (rooms: Room[]) => void
}

export function AddRooms({ db, venueId, kind, floors, onAdded }: Props) {
  const word = placeWord(kind)
  const one = placeWord(kind, false)
  // A restaurant names each screen ("Main hall", "Bar"), one at a time.
  const restaurant = kind === 'restaurant'
  const [run, setRun] = useState(!restaurant)
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [floor, setFloor] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaved(null)
    let numbers: string[]
    if (run) {
      const made = roomRange(first, last || first)
      if (typeof made === 'string') return setProblem(made)
      numbers = made
    } else {
      const single = cleanRoomNumber(first)
      if (!single)
        return setProblem(
          restaurant
            ? 'Please say where the screen is.'
            : `Please give the ${one} its number or name.`,
        )
      numbers = [single]
    }
    setBusy(true)
    setProblem(null)
    const answer = await addRooms(db, venueId, numbers, floor.trim() || null)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onAdded(answer.data)
    setSaved(numbers.length === 1 ? `${numbers[0]} added.` : `${numbers.length} ${word} added.`)
    setFirst('')
    setLast('')
  }

  return (
    <form className={styles.panel} onSubmit={save} noValidate>
      <h2 className={styles.panelTitle}>Add {word}</h2>
      {!restaurant && (
        <div className={styles.choices} role="radiogroup" aria-label={`How many ${word}`}>
          <button
            type="button"
            role="radio"
            aria-checked={run}
            className={`${styles.choice} ${run ? styles.choiceOn : ''}`}
            onClick={() => setRun(true)}
          >
            A run of {word}
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={!run}
            className={`${styles.choice} ${!run ? styles.choiceOn : ''}`}
            onClick={() => setRun(false)}
          >
            One {one}
          </button>
        </div>
      )}

      <div className={styles.row}>
        <div>
          <label className={styles.label} htmlFor="room-first">
            {run ? 'From' : restaurant ? 'Where the screen is' : `Room number or name`}
          </label>
          <input
            id="room-first"
            className={styles.field}
            inputMode={run ? 'numeric' : 'text'}
            value={first}
            maxLength={40}
            placeholder={run ? '101' : restaurant ? 'Main hall' : 'Garden Suite'}
            onChange={(e) => setFirst(e.target.value)}
          />
        </div>
        {run && (
          <div>
            <label className={styles.label} htmlFor="room-last">
              To
            </label>
            <input
              id="room-last"
              className={styles.field}
              inputMode="numeric"
              value={last}
              maxLength={6}
              placeholder="120"
              onChange={(e) => setLast(e.target.value)}
            />
          </div>
        )}
      </div>

      <span className={styles.label}>{restaurant ? 'Area' : 'Floor'} (if it helps)</span>
      <div className={styles.choices}>
        {floors.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={floor === f}
            className={`${styles.choice} ${floor === f ? styles.choiceOn : ''}`}
            onClick={() => setFloor(floor === f ? '' : f)}
          >
            {f}
          </button>
        ))}
        <input
          className={`${styles.field} ${styles.floorField}`}
          aria-label={restaurant ? 'Area' : 'Floor'}
          placeholder={
            floors.length
              ? `Another ${restaurant ? 'area' : 'floor'}`
              : restaurant
                ? 'Ground floor, Terrace'
                : 'Ground, 1, 2'
          }
          maxLength={40}
          value={floors.includes(floor) ? '' : floor}
          onChange={(e) => setFloor(e.target.value)}
        />
      </div>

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
      <button className={styles.primary} type="submit" disabled={busy}>
        {busy ? 'Adding…' : `Add ${run ? word : restaurant ? 'the screen' : one}`}
      </button>
    </form>
  )
}
