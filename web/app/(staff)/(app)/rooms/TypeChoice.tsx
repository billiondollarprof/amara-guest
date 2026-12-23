// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * TypeChoice.tsx: the room type, picked while rooms are added. The hotel's
 * own types first (with their price), then the usual names it has not
 * used, then Other. A new one asks for its price, and is saved for the
 * hotel when the rooms are added, so next time it is one tap.
 *
 * Why: Anthony, 2026-12-16: admin sets up every room "with the room type
 * and their price, just like you add as inventory", and each hotel names
 * its types its own way. More than 3 or 4 choices is a drop down
 * (2026-12-21); Other is always there.
 *
 * Never: save anything itself (AddRooms saves the type, then the rooms, in
 * one tap); offer a type that was removed.
 */
'use client'

import { currencySymbol, formatPrice } from '@amara/shared'
import { USUAL_TYPES, type RoomType } from '@/lib/venues/roomTypes'
import styles from '@/lib/ui/panels.module.css'

// What is picked: one of the hotel's types, or a new name with its price.
export type TypePicked =
  | { kind: 'none' }
  | { kind: 'mine'; id: string }
  | { kind: 'new'; name: string; price: string; other: boolean }

type Props = {
  types: RoomType[]
  currency: string
  value: TypePicked
  onChange: (value: TypePicked) => void
}

const OTHER = '__other__'

export function TypeChoice({ types, currency, value, onChange }: Props) {
  // ===== 1. What is offered ===================================================
  const live = types.filter((t) => !t.archived_at)
  const taken = new Set(live.map((t) => t.name.toLowerCase()))
  const usual = USUAL_TYPES.filter((n) => !taken.has(n.toLowerCase()))
  const chosen = value.kind === 'mine' ? live.find((t) => t.id === value.id) : undefined

  const pickMine = (id: string) => onChange({ kind: 'mine', id })
  const pickUsual = (name: string) =>
    onChange({ kind: 'new', name, price: value.kind === 'new' ? value.price : '', other: false })
  const pickOther = () => onChange({ kind: 'new', name: '', price: '', other: true })
  const isOther = value.kind === 'new' && value.other

  // ===== 2. The drop down ====================================================
  const listValue =
    value.kind === 'mine'
      ? value.id
      : isOther
        ? OTHER
        : value.kind === 'new'
          ? `usual:${value.name}`
          : ''

  return (
    <>
      <label className={styles.label} htmlFor="add-type">
        Room type
      </label>
      <select
        className={styles.field}
        id="add-type"
        value={listValue}
        onChange={(e) => {
          const v = e.target.value
          if (v === OTHER) pickOther()
          else if (v.startsWith('usual:')) pickUsual(v.slice(6))
          else if (v) pickMine(v)
          else onChange({ kind: 'none' })
        }}
      >
        <option value="">Pick the room type</option>
        {live.map((t) => (
          <option key={t.id} value={t.id}>
            {t.name}
          </option>
        ))}
        {usual.map((n) => (
          <option key={n} value={`usual:${n}`}>
            {n}
          </option>
        ))}
        <option value={OTHER}>Other</option>
      </select>

      {/* ===== 3. The price: shown for the hotel's own, asked for a new one == */}
      {chosen && (
        <p className={styles.quiet}>
          {chosen.price_minor === null
            ? `${chosen.name} has no price yet. Set it under Room types and prices.`
            : `${chosen.name}, ${formatPrice(chosen.price_minor, currency)} a night.`}
        </p>
      )}
      {value.kind === 'new' && (
        <div className={styles.row}>
          {value.other && (
            <div>
              <label className={styles.label} htmlFor="add-type-name">
                Name of the room type
              </label>
              <input
                id="add-type-name"
                className={styles.field}
                value={value.name}
                maxLength={40}
                placeholder="Ocean View"
                autoFocus
                onChange={(e) => onChange({ ...value, name: e.target.value })}
              />
            </div>
          )}
          <div>
            <label className={styles.label} htmlFor="add-type-price">
              Price a night ({currencySymbol(currency).trim()})
            </label>
            <input
              id="add-type-price"
              className={styles.field}
              inputMode="decimal"
              value={value.price}
              maxLength={14}
              placeholder="45000"
              onChange={(e) => onChange({ ...value, price: e.target.value })}
            />
          </div>
        </div>
      )}
    </>
  )
}
