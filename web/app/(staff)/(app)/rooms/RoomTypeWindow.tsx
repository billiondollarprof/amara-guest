// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * RoomTypeWindow.tsx: the floating window for one room type: rename it,
 * change its price a night, or remove it (asked twice).
 *
 * Why: Rhema's rule (2026-12-02): anything that asks "are you sure" is a
 * window in the middle that blocks the page, says what will happen, then
 * asks.
 *
 * Never: delete a type (removing archives it, so past stays keep their
 * price); remove a type rooms still use (they would lose their price).
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { currencySymbol, parsePrice, priceForEditing } from '@amara/shared'
import { saveRoomType, type RoomType, type RoomTypeChanges } from '@/lib/venues/roomTypes'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  type: RoomType
  currency: string
  // Live rooms of this type.
  rooms: number
  // Names already used by live types, in small letters.
  taken: Set<string>
  onSaved: (type: RoomType) => void
  onClose: () => void
}

export function RoomTypeWindow({ db, type, currency, rooms, taken, onSaved, onClose }: Props) {
  const [name, setName] = useState(type.name)
  const [price, setPrice] = useState(priceForEditing(type.price_minor))
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // Escape closes the window, as people expect.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, busy])

  async function save(changes: RoomTypeChanges) {
    setBusy(true)
    setProblem(null)
    const answer = await saveRoomType(db, type.id, changes)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSaved(answer.data)
    onClose()
  }

  function saveDetails(event: React.FormEvent) {
    event.preventDefault()
    const tidy = name.replace(/\s+/g, ' ').trim()
    if (!tidy) return setProblem('Please keep a name.')
    if (tidy.toLowerCase() !== type.name.toLowerCase() && taken.has(tidy.toLowerCase()))
      return setProblem(`${tidy} is already here.`)
    const minor = parsePrice(price)
    if (typeof minor === 'string') return setProblem(minor)
    void save({ name: tidy, price_minor: minor })
  }

  return (
    <div className={styles.backdrop} onClick={() => !busy && onClose()}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="type-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        {confirming ? (
          <>
            <h2 id="type-window-title" className={styles.panelTitle}>
              Remove {type.name}?
            </h2>
            <p className={styles.lead}>
              It leaves the list of room types. Past stays keep their price, and you can bring it
              back at any time.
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
                Remove {type.name}
              </button>
            </div>
          </>
        ) : (
          <form onSubmit={saveDetails} noValidate>
            <h2 id="type-window-title" className={styles.panelTitle}>
              {type.name}
            </h2>
            <label className={styles.label} htmlFor="type-edit-name">
              Name of the room type
            </label>
            <input
              id="type-edit-name"
              className={styles.field}
              value={name}
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
            />
            <label className={styles.label} htmlFor="type-edit-price">
              Price a night ({currencySymbol(currency).trim()})
            </label>
            <input
              id="type-edit-price"
              className={styles.field}
              inputMode="decimal"
              value={price}
              maxLength={14}
              placeholder="45000"
              onChange={(e) => setPrice(e.target.value)}
            />
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}
              </p>
            )}
            <div className={styles.windowActions}>
              <button
                type="button"
                className={styles.link}
                onClick={() =>
                  rooms > 0
                    ? setProblem(
                        `${rooms === 1 ? '1 room is' : `${rooms} rooms are`} ${type.name}. Give ${rooms === 1 ? 'it' : 'them'} another type first.`,
                      )
                    : setConfirming(true)
                }
              >
                Remove
              </button>
              <button type="button" className={styles.link} onClick={onClose}>
                Close
              </button>
              <button type="submit" className={styles.primary} disabled={busy}>
                {busy ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
