// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/MenuPanel.tsx: the restaurant's menu, section by section in meal
 * order, each dish with its price. Tap one to change it. Owners and
 * managers also see Add a dish.
 *
 * Why: the restaurant's screens show these dishes in turn (BUILD R.4), so
 * this list is what guests see, in the same order.
 *
 * Never: show another venue's dishes (RLS), or hide that a dish is sold
 * out or taken off.
 */
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice, sortSections } from '@amara/shared'
import { listDishes, type Dish } from '@/lib/menu/data'
import { AddDish } from './AddDish'
import { DishWindow } from './DishWindow'
import panels from '@/lib/ui/panels.module.css'
import styles from './menu.module.css'
import { keptNow } from '@/lib/early/kept'
import { Cut } from '@/lib/ui/Cut'

type Props = { db: SupabaseClient; venueId: string; currency: string; canEdit: boolean }

export function MenuPanel({ db, venueId, currency, canEdit }: Props) {
  const [dishes, setDishes] = useState<Dish[] | null>(() => keptNow<Dish[]>('dishes', venueId))
  const [problem, setProblem] = useState<string | null>(null)
  const [open, setOpen] = useState<Dish | null>(null)
  const [showOff, setShowOff] = useState(false)

  // ===== 1. Load =============================================================
  const load = useCallback(async () => {
    const answer = await listDishes(db, venueId)
    if (answer.problem !== null) setProblem(answer.problem)
    else setDishes(answer.data)
  }, [db, venueId])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  // ===== 2. Group by section, in meal order ==================================
  const live = useMemo(() => (dishes ?? []).filter((d) => !d.archived_at), [dishes])
  const off = useMemo(() => (dishes ?? []).filter((d) => d.archived_at), [dishes])
  const known = useMemo(() => sortSections(live.map((d) => d.section)), [live])
  const groups = useMemo(() => {
    const list = showOff ? off : live
    return sortSections(list.map((d) => d.section)).map(
      (section) =>
        [
          section,
          list
            .filter((d) => d.section === section)
            .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
        ] as const,
    )
  }, [live, off, showOff])
  const nextOrder = (dishes ?? []).reduce((most, d) => Math.max(most, d.sort_order), 0) + 1

  // ===== 3. Keep the list in step with saves ================================
  const added = (dish: Dish) => setDishes((now) => [...(now ?? []), dish])
  const saved = (dish: Dish) =>
    setDishes((now) => (now ?? []).map((d) => (d.id === dish.id ? dish : d)))

  if (problem && !dishes)
    return (
      <p className={panels.problem} role="alert">
        {problem}{' '}
        <button type="button" className={panels.link} onClick={() => void load()}>
          Try again
        </button>
      </p>
    )
  if (!dishes) return <p className={panels.quiet}>Loading the menu…</p>

  const soldOut = live.filter((d) => d.sold_out).length
  return (
    <>
      {canEdit && (
        <AddDish
          db={db}
          venueId={venueId}
          currency={currency}
          known={known}
          nextOrder={nextOrder}
          onAdded={added}
        />
      )}
      <section className={panels.panel} aria-label="Your menu">
        <h2 className={panels.panelTitle}>
          {showOff ? `Taken off (${off.length})` : `Your menu (${live.length})`}
        </h2>
        {!showOff && soldOut > 0 && (
          <p className={panels.quiet}>
            {soldOut} sold out for now. Your screens skip {soldOut === 1 ? 'it' : 'them'}.
          </p>
        )}
        {groups.length === 0 && (
          <p className={panels.quiet}>
            {showOff
              ? 'Nothing taken off.'
              : canEdit
                ? 'No dishes yet. Add the first one above.'
                : 'No dishes yet. Someone with admin access adds them.'}
          </p>
        )}
        {groups.map(([section, list]) => (
          <div key={section}>
            <p className={panels.floor}>{section}</p>
            <ul className={styles.dishes}>
              {list.map((dish) => (
                <li key={dish.id}>
                  <button
                    type="button"
                    className={`${styles.dish} ${dish.sold_out ? styles.soldOut : ''}`}
                    onClick={() => setOpen(dish)}
                  >
                    <span className={styles.dishMain}>
                      <Cut className={styles.dishName}>{dish.name}</Cut>
                      {dish.note && <Cut className={styles.dishNote}>{dish.note}</Cut>}
                      {dish.sold_out && <span className={styles.badge}>Sold out</span>}
                    </span>
                    <span className={styles.price}>
                      {formatPrice(dish.price_minor, currency) || 'No price'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {(off.length > 0 || showOff) && (
          <button type="button" className={panels.link} onClick={() => setShowOff(!showOff)}>
            {showOff ? 'Back to your menu' : `See dishes taken off (${off.length})`}
          </button>
        )}
      </section>
      {open && (
        <DishWindow
          db={db}
          dish={open}
          currency={currency}
          known={known}
          canEdit={canEdit}
          onSaved={saved}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
