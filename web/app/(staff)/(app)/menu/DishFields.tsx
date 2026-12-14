// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/DishFields.tsx: the boxes for one dish (section, name, price, a
 * short note), used both to add a dish and to change one, and the check
 * that turns them into what the database keeps.
 *
 * Why: one form, so adding and changing can never ask different things.
 *
 * Never: save a price that is not clearly a number (parsePrice says why).
 */
'use client'

import { useId } from 'react'
import { currencySymbol, parsePrice } from '@amara/shared'
import { SectionPick } from './SectionPick'
import styles from '@/lib/ui/panels.module.css'

export type DishTyped = { section: string; name: string; price: string; note: string }

export type DishReady = {
  section: string
  name: string
  price_minor: number | null
  note: string | null
}

// What was typed, checked: the dish to save, or a sentence saying what to fix.
export function readyDish(typed: DishTyped): DishReady | string {
  const section = typed.section.replace(/\s+/g, ' ').trim()
  const name = typed.name.replace(/\s+/g, ' ').trim()
  if (!section) return 'Please pick a section.'
  if (!name) return 'Please give the dish its name.'
  const price = parsePrice(typed.price)
  if (typeof price === 'string') return price
  return { section, name, price_minor: price, note: typed.note.trim() || null }
}

type Props = {
  typed: DishTyped
  known: string[]
  currency: string
  disabled?: boolean
  onChange: (typed: DishTyped) => void
}

export function DishFields({ typed, known, currency, disabled = false, onChange }: Props) {
  const id = useId()
  const set = (part: Partial<DishTyped>) => onChange({ ...typed, ...part })
  return (
    <>
      <SectionPick
        value={typed.section}
        known={known}
        disabled={disabled}
        onChange={(section) => set({ section })}
      />
      <div className={styles.row}>
        <div>
          <label className={styles.label} htmlFor={`${id}-name`}>
            Dish
          </label>
          <input
            id={`${id}-name`}
            className={styles.field}
            value={typed.name}
            maxLength={80}
            placeholder="Jollof rice and chicken"
            disabled={disabled}
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
        <div>
          <label className={styles.label} htmlFor={`${id}-price`}>
            Price ({currencySymbol(currency).trim()})
          </label>
          <input
            id={`${id}-price`}
            className={styles.field}
            inputMode="decimal"
            value={typed.price}
            maxLength={14}
            placeholder="4500"
            disabled={disabled}
            onChange={(e) => set({ price: e.target.value })}
          />
        </div>
      </div>
      <label className={styles.label} htmlFor={`${id}-note`}>
        A short line guests see (if it helps)
      </label>
      <input
        id={`${id}-note`}
        className={styles.field}
        value={typed.note}
        maxLength={240}
        placeholder="Smoky party jollof, served with plantain"
        disabled={disabled}
        onChange={(e) => set({ note: e.target.value })}
      />
    </>
  )
}
