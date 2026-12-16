// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * AddRooms.tsx: add one room, or a run of them ("from 101 to 120"), with
 * the floor picked from the floors already there or typed once, and (at a
 * hotel) the room type, which brings its price (TypeChoice.tsx).
 *
 * Why: a hotel should be set up in a minute. A run of 20 rooms is one tap.
 * Anthony, 2026-12-16: rooms are set up once, by admin, "with the room type
 * and their price, just like you add as inventory". The front desk only
 * picks a room.
 * A restaurant adds its screens one at a time, each named for where it
 * hangs, with an area in place of a floor.
 *
 * Never: add rooms twice for one tap (the button waits for the save); add a
 * hotel room with no type; make a new type twice when a save is tried again.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanRoomNumber, parsePrice, placeWord, roomRange } from '@amara/shared'
import { addRooms, type Room, type VenueKind } from '@/lib/venues/data'
import { addRoomType, type RoomType } from '@/lib/venues/roomTypes'
import { TypeChoice, type TypePicked } from './TypeChoice'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  kind: VenueKind
  floors: string[]
  // The hotel's room types; empty at a restaurant.
  types: RoomType[]
  currency: string
  onAdded: (rooms: Room[]) => void
  // A new type made here, so the list of types shows it at once.
  onTypeAdded: (type: RoomType) => void
}

export function AddRooms({
  db,
  venueId,
  kind,
  floors,
  types,
  currency,
  onAdded,
  onTypeAdded,
}: Props) {
  const word = placeWord(kind)
  const one = placeWord(kind, false)
  // A restaurant names each screen ("Main hall", "Bar"), one at a time.
  const restaurant = kind === 'restaurant'
  const [run, setRun] = useState(!restaurant)
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [floor, setFloor] = useState('')
  const [type, setType] = useState<TypePicked>({ kind: 'none' })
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

    // The type: one of the hotel's own, or a new one with its price.
    let typeId: string | null = null
    let newType: { name: string; price_minor: number } | null = null
    if (!restaurant) {
      if (type.kind === 'none') return setProblem('Please pick the room type.')
      if (type.kind === 'mine') typeId = type.id
      else {
        const name = type.name.replace(/\s+/g, ' ').trim()
        if (!name) return setProblem('Please type the name of the room type.')
        const same = types.find(
          (t) => !t.archived_at && t.name.toLowerCase() === name.toLowerCase(),
        )
        const minor = parsePrice(type.price)
        if (same) typeId = same.id
        else if (minor === null) return setProblem(`Please give ${name} its price a night.`)
        else if (typeof minor === 'string') return setProblem(minor)
        else newType = { name, price_minor: minor }
      }
    }

    setBusy(true)
    setProblem(null)
    if (newType) {
      const made = await addRoomType(db, venueId, { ...newType, sort_order: types.length })
      if (made.problem !== null) {
        setBusy(false)
        return setProblem(made.problem)
      }
      onTypeAdded(made.data)
      typeId = made.data.id
      // Saved for the hotel: a second try picks it, never makes it twice.
      setType({ kind: 'mine', id: made.data.id })
    }
    const answer = await addRooms(db, venueId, numbers, floor.trim() || null, typeId)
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

      {!restaurant && (
        <TypeChoice types={types} currency={currency} value={type} onChange={setType} />
      )}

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
