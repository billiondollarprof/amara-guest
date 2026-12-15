// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * RoomTypes.tsx: the hotel's room types and the price a night of each, and
 * (for admin access) adding a type with one tap on a usual name.
 *
 * Why: Anthony, 2026-12-14: every room has a price, one price per type of
 * room, set by the owner, a manager or a supervisor with admin access, never front desk.
 * Front desk sees the prices, so they can tell a guest.
 *
 * Never: offer to add or change a price to front desk (the database
 * refuses it too); add a type twice for one tap.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { currencySymbol, formatPrice, parsePrice } from '@amara/shared'
import { addRoomType, USUAL_TYPES, type RoomType } from '@/lib/venues/roomTypes'
import { RoomTypeWindow } from './RoomTypeWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './rooms.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  currency: string
  canEdit: boolean
  types: RoomType[]
  // How many live rooms are of each type, by type id.
  inUse: Map<string, number>
  onChanged: (type: RoomType) => void
}

export function priceWords(minor: number | null, currency: string) {
  return minor === null ? 'No price yet' : `${formatPrice(minor, currency)} a night`
}

export function RoomTypes({ db, venueId, currency, canEdit, types, inUse, onChanged }: Props) {
  const live = types.filter((t) => !t.archived_at)
  const taken = new Set(live.map((t) => t.name.toLowerCase()))
  const offered = USUAL_TYPES.filter((n) => !taken.has(n.toLowerCase()))
  const [name, setName] = useState('')
  const [other, setOther] = useState(false)
  const [price, setPrice] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [open, setOpen] = useState<RoomType | null>(null)

  async function add(event: React.FormEvent) {
    event.preventDefault()
    setSaved(null)
    const tidy = name.replace(/\s+/g, ' ').trim()
    if (!tidy) return setProblem('Please pick or type the room type.')
    const same = live.find((t) => t.name.toLowerCase() === tidy.toLowerCase())
    if (same) return setProblem(`${same.name} is already here.`)
    const minor = parsePrice(price)
    if (typeof minor === 'string') return setProblem(minor)
    setBusy(true)
    setProblem(null)
    const answer = await addRoomType(db, venueId, {
      name: tidy,
      price_minor: minor,
      sort_order: types.length,
    })
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onChanged(answer.data)
    setSaved(`${answer.data.name} added, ${priceWords(answer.data.price_minor, currency)}.`)
    setName('')
    setPrice('')
    setOther(false)
  }

  return (
    <section className={styles.panel} aria-label="Room types and prices">
      <h2 className={styles.panelTitle}>Room types and prices</h2>
      {live.length === 0 && (
        <p className={styles.quiet}>
          {canEdit
            ? 'No room types yet. Add each kind of room with its price a night.'
            : 'No room types yet. The owner, a manager or a supervisor with admin access adds them.'}
        </p>
      )}
      {live.length > 0 && (
        <ul className={own.types}>
          {live.map((t) => {
            const count = inUse.get(t.id) ?? 0
            const body = (
              <>
                <span className={own.typeName}>{t.name}</span>
                <span className={own.typeRooms}>{count === 1 ? '1 room' : `${count} rooms`}</span>
                <span className={own.typePrice}>{priceWords(t.price_minor, currency)}</span>
              </>
            )
            return (
              <li key={t.id}>
                {canEdit ? (
                  <button type="button" className={own.type} onClick={() => setOpen(t)}>
                    {body}
                  </button>
                ) : (
                  <div className={own.type}>{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {canEdit && (
        <form onSubmit={add} noValidate>
          <span className={styles.label} id="type-pick">
            Add a room type
          </span>
          <div className={styles.choices} role="group" aria-labelledby="type-pick">
            {offered.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={!other && name === n}
                className={`${styles.choice} ${!other && name === n ? styles.choiceOn : ''}`}
                onClick={() => {
                  setOther(false)
                  setName(n)
                }}
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={other}
              className={`${styles.choice} ${other ? styles.choiceOn : ''}`}
              onClick={() => {
                setOther(true)
                setName('')
              }}
            >
              Other
            </button>
          </div>
          <div className={styles.row}>
            {other && (
              <div>
                <label className={styles.label} htmlFor="type-name">
                  Name of the room type
                </label>
                <input
                  id="type-name"
                  className={styles.field}
                  value={name}
                  maxLength={40}
                  placeholder="Ocean View"
                  autoFocus
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className={styles.label} htmlFor="type-price">
                Price a night ({currencySymbol(currency).trim()})
              </label>
              <input
                id="type-price"
                className={styles.field}
                inputMode="decimal"
                value={price}
                maxLength={14}
                placeholder="45000"
                onChange={(e) => setPrice(e.target.value)}
              />
            </div>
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
            {busy ? 'Adding…' : 'Add room type'}
          </button>
        </form>
      )}
      {open && (
        <RoomTypeWindow
          db={db}
          type={open}
          currency={currency}
          rooms={inUse.get(open.id) ?? 0}
          taken={taken}
          onSaved={onChanged}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  )
}
