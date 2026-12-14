// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * RoomWindow.tsx: the floating window for one room: rename it, change its
 * floor and (at a hotel) its room type, archive it (or bring it back), and
 * pair its TV.
 *
 * Why: Rhema's rule (2026-12-02): anything that asks "are you sure" is a
 * window in the middle that blocks the page, says what will happen, then
 * asks. Archiving asks twice: once to open, once to confirm.
 *
 * Never: delete a room. Archive keeps past stays pointing at it.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { cleanRoomNumber } from '@amara/shared'
import { saveRoom, type Room, type VenueKind } from '@/lib/venues/data'
import type { RoomType } from '@/lib/venues/roomTypes'
import type { RoomTv } from '@/lib/venues/tvs'
import { TvSection } from './TvSection'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  room: Room
  tv: RoomTv | null
  onTvChanged: () => void
  word: string
  kind: VenueKind
  // The hotel's room types; empty at a restaurant.
  types: RoomType[]
  canEdit: boolean
  onSaved: (room: Room) => void
  onClose: () => void
}

// The room's type: one tap on up to 8, a list with a search above 8. Only
// live types are offered, plus the room's own if it was removed since.
function TypePick({
  types,
  value,
  disabled,
  onChange,
}: {
  types: RoomType[]
  value: string | null
  disabled: boolean
  onChange: (id: string | null) => void
}) {
  const offered = types.filter((t) => !t.archived_at || t.id === value)
  if (offered.length === 0)
    return (
      <p className={styles.quiet}>
        {disabled
          ? 'No room types yet.'
          : 'Add room types and their prices on this screen, then give this room its type.'}
      </p>
    )
  return (
    <>
      <span className={styles.label} id="room-type-pick">
        Room type
      </span>
      {offered.length <= 8 ? (
        <div className={styles.choices} role="group" aria-labelledby="room-type-pick">
          {offered.map((t) => (
            <button
              key={t.id}
              type="button"
              disabled={disabled}
              aria-pressed={value === t.id}
              className={`${styles.choice} ${value === t.id ? styles.choiceOn : ''}`}
              onClick={() => onChange(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
      ) : (
        <select
          className={styles.field}
          aria-labelledby="room-type-pick"
          value={value ?? ''}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">Pick a room type</option>
          {offered.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      )}
    </>
  )
}

export function RoomWindow({
  db,
  venueId,
  room,
  tv,
  onTvChanged,
  word,
  kind,
  types,
  canEdit,
  onSaved,
  onClose,
}: Props) {
  const [number, setNumber] = useState(room.number)
  const [name, setName] = useState(room.name ?? '')
  const [floor, setFloor] = useState(room.floor ?? '')
  const [typeId, setTypeId] = useState<string | null>(room.room_type_id)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // Escape closes the window, as people expect.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  async function save(changes: Parameters<typeof saveRoom>[2]) {
    setBusy(true)
    setProblem(null)
    const answer = await saveRoom(db, room.id, changes)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSaved(answer.data)
    onClose()
  }

  function saveDetails(event: React.FormEvent) {
    event.preventDefault()
    const tidy = cleanRoomNumber(number)
    if (!tidy) return setProblem(`Please give the ${word} its number or name.`)
    void save({
      number: tidy,
      name: name.trim() || null,
      floor: floor.trim() || null,
      ...(kind === 'hotel' ? { room_type_id: typeId } : {}),
    })
  }

  const archived = room.archived_at !== null
  const restaurant = kind === 'restaurant'
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        {confirming ? (
          <>
            <h2 id="room-window-title" className={styles.panelTitle}>
              Archive {room.number}?
            </h2>
            <p className={styles.lead}>
              {restaurant
                ? 'It leaves the list and the screen stops showing anything. You can bring it back at any time.'
                : 'It leaves the list and its TV stops showing anything. Past stays keep it, and you can bring it back at any time.'}
            </p>
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            <div className={styles.windowActions}>
              <button type="button" className={styles.link} onClick={() => setConfirming(false)}>
                Keep it
              </button>
              <button
                type="button"
                className={styles.primary}
                disabled={busy}
                onClick={() => void save({ archived_at: new Date().toISOString() })}
              >
                Archive {room.number}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={saveDetails} noValidate>
            <h2 id="room-window-title" className={styles.panelTitle}>
              {room.number}
            </h2>
            <label className={styles.label} htmlFor="room-number">
              {restaurant ? 'Where the screen is' : 'Number or name on the door'}
            </label>
            <input
              id="room-number"
              className={styles.field}
              value={number}
              maxLength={40}
              disabled={!canEdit}
              onChange={(e) => setNumber(e.target.value)}
            />
            {!restaurant && (
              <>
                <label className={styles.label} htmlFor="room-name">
                  A name guests see (if it has one)
                </label>
                <input
                  id="room-name"
                  className={styles.field}
                  value={name}
                  maxLength={80}
                  placeholder="Ocean View Suite"
                  disabled={!canEdit}
                  onChange={(e) => setName(e.target.value)}
                />
              </>
            )}
            <label className={styles.label} htmlFor="room-floor">
              {restaurant ? 'Area' : 'Floor'}
            </label>
            <input
              id="room-floor"
              className={styles.field}
              value={floor}
              maxLength={40}
              disabled={!canEdit}
              onChange={(e) => setFloor(e.target.value)}
            />
            {!restaurant && (
              <TypePick types={types} value={typeId} disabled={!canEdit} onChange={setTypeId} />
            )}
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            <div className={styles.windowActions}>
              {canEdit && !archived && (
                <button type="button" className={styles.link} onClick={() => setConfirming(true)}>
                  Archive
                </button>
              )}
              {canEdit && archived && (
                <button
                  type="button"
                  className={styles.link}
                  disabled={busy}
                  onClick={() => void save({ archived_at: null })}
                >
                  Bring it back
                </button>
              )}
              <button type="button" className={styles.link} onClick={onClose}>
                Close
              </button>
              {canEdit && !archived && (
                <button type="submit" className={styles.primary} disabled={busy}>
                  {busy ? 'Saving…' : 'Save'}
                </button>
              )}
            </div>
          </form>
        )}
        {!confirming && !archived && (
          <TvSection
            db={db}
            venueId={venueId}
            roomId={room.id}
            tv={tv}
            canEdit={canEdit}
            restaurant={restaurant}
            onChanged={onTvChanged}
          />
        )}
      </div>
    </div>
  )
}
