// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/MenuPanel.tsx: the restaurant's menu, section by section in meal
 * order, each dish with its price. Tap one to change it. Owners and
 * managers also see Add a dish.
 *
 * Why: the restaurant's screens show these dishes in turn (BUILD R.4), so
 * this list is what guests see, in the same order. At a hotel the menu is
 * split by department, Kitchen and Bar, each its own menu on the TVs
 * (BOOKINGS-AND-BILLS.md section 9): a switch at the top picks which.
 * Find a dish narrows the list as you type, and points to the other
 * department's menu when the dish is there instead.
 *
 * Never: show another venue's dishes (RLS), or hide that a dish is sold
 * out or taken off.
 */
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { closeDishes, findDishes, formatPrice, sortSections } from '@amara/shared'
import { listDishes, type Dish } from '@/lib/menu/data'
import type { Department, Job } from '@/lib/menu/departments'
import { AddDish } from './AddDish'
import { DishWindow } from './DishWindow'
import panels from '@/lib/ui/panels.module.css'
import { Pick } from '@/lib/ui/Pick'
import styles from './menu.module.css'
import { keptNow } from '@/lib/early/kept'
import { Cut } from '@/lib/ui/Cut'

type Props = {
  db: SupabaseClient
  venueId: string
  currency: string
  canEdit: boolean
  // A hotel's Kitchen and Bar; none at a restaurant.
  departments?: Department[]
}

export function MenuPanel({ db, venueId, currency, canEdit, departments }: Props) {
  const [job, setJob] = useState<Job>('kitchen')
  const split = !!departments && departments.length > 1
  const ofJob = (d: Dish) => !split || (d.department ?? 'kitchen') === job
  const [dishes, setDishes] = useState<Dish[] | null>(() => keptNow<Dish[]>('dishes', venueId))
  const [problem, setProblem] = useState<string | null>(null)
  const [open, setOpen] = useState<Dish | null>(null)
  const [showOff, setShowOff] = useState(false)
  const [find, setFind] = useState('')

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
  const live = useMemo(
    () => (dishes ?? []).filter((d) => !d.archived_at && ofJob(d)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dishes, job, split],
  )
  const off = useMemo(
    () => (dishes ?? []).filter((d) => d.archived_at && ofJob(d)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dishes, job, split],
  )
  const known = useMemo(() => sortSections(live.map((d) => d.section)), [live])
  const groups = useMemo(() => {
    const list = findDishes(showOff ? off : live, find)
    return sortSections(list.map((d) => d.section)).map(
      (section) =>
        [
          section,
          list
            .filter((d) => d.section === section)
            .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
        ] as const,
    )
  }, [live, off, showOff, find])
  // Searching at a hotel: the other department's dishes that match, so a
  // drink looked for on the kitchen's menu can be found on the bar's.
  const elsewhere =
    split && find.trim()
      ? (departments ?? [])
          .filter((d) => d.job !== job)
          .map((d) => ({
            dep: d,
            n: findDishes(
              (dishes ?? []).filter(
                (x) => !!x.archived_at === showOff && (x.department ?? 'kitchen') === d.job,
              ),
              find,
            ).length,
          }))
          .filter((e) => e.n > 0)
      : []
  // Nothing matches: the dishes close to it, by kind (shared/dish-kinds.ts),
  // from every menu at the hotel, so a drink asked for on the kitchen's
  // menu is offered from the bar's (BOOKINGS-AND-BILLS.md section 11).
  const close =
    groups.length === 0 && elsewhere.length === 0 && find.trim()
      ? closeDishes(
          (dishes ?? []).filter((x) => !!x.archived_at === showOff),
          find,
        )
      : []
  const nextOrder = (dishes ?? []).reduce((most, d) => Math.max(most, d.sort_order), 0) + 1

  // ===== 3. Keep the list in step with saves ================================
  const added = (dish: Dish) => setDishes((now) => [...(now ?? []), dish])
  const saved = (dish: Dish) => {
    setDishes((now) => (now ?? []).map((d) => (d.id === dish.id ? dish : d)))
    // Its window stays open after a new picture, and shows it.
    setOpen((now) => (now?.id === dish.id ? dish : now))
  }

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
  const depName = departments?.find((d) => d.job === job)?.name
  return (
    <>
      {split && (
        <Pick
          kind="tab"
          look={{ row: styles.depTabs, item: styles.depTab, on: styles.depTabOn }}
          options={departments!.map((d) => ({ value: d.job, label: d.name }))}
          value={job}
          label="Menus"
          caption="Menu"
          onPick={(next) => {
            setJob(next)
            setShowOff(false)
          }}
        />
      )}
      {canEdit && (
        <AddDish
          key={split ? job : 'menu'}
          departments={split ? departments : undefined}
          job={split ? job : undefined}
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
          {showOff
            ? `Taken off (${off.length})`
            : `${split && depName ? `${depName} menu` : 'Your menu'} (${live.length})`}
        </h2>
        {!showOff && soldOut > 0 && (
          <p className={panels.quiet}>
            {soldOut} sold out for now. Your screens skip {soldOut === 1 ? 'it' : 'them'}.
          </p>
        )}
        {(showOff ? off : live).length > 0 && (
          <div className={styles.find}>
            <label className={panels.label} htmlFor={`find-${venueId}`}>
              Find a dish
            </label>
            <input
              id={`find-${venueId}`}
              type="search"
              className={panels.field}
              value={find}
              placeholder="A few letters of its name"
              autoComplete="off"
              onChange={(e) => setFind(e.target.value)}
            />
          </div>
        )}
        {groups.length > 0 || (showOff ? off : live).length === 0 ? null : close.length > 0 ? (
          <p className={panels.quiet}>
            “{find.trim()}” is not on the menu, but you might be looking for one of these.
          </p>
        ) : (
          <p className={panels.quiet}>Nothing here matches “{find.trim()}”.</p>
        )}
        {close.length > 0 && (
          <ul className={styles.dishes} aria-label="Close to what you typed">
            {close.map((dish) => {
              const theirs = (dish.department ?? 'kitchen') !== job && split
              const depOf = departments?.find((d) => d.job === (dish.department ?? 'kitchen'))
              return (
                <li key={dish.id}>
                  <button
                    type="button"
                    className={`${styles.dish} ${dish.sold_out ? styles.soldOut : ''}`}
                    onClick={() => {
                      if (!theirs) return setOpen(dish)
                      // On the other menu: open it with this dish at the top.
                      setJob(dish.department ?? 'kitchen')
                      setFind(dish.name)
                    }}
                  >
                    <span className={styles.dishMain}>
                      <Cut className={styles.dishName}>{dish.name}</Cut>
                      <Cut className={styles.dishNote}>
                        {theirs && depOf ? `On the ${depOf.name} menu` : dish.section}
                      </Cut>
                      {dish.sold_out && <span className={styles.badge}>Sold out</span>}
                    </span>
                    <span className={styles.price}>
                      {formatPrice(dish.price_minor, currency) || 'No price'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {elsewhere.map(({ dep, n }) => (
          <button
            key={dep.job}
            type="button"
            className={panels.link}
            onClick={() => setJob(dep.job)}
          >
            {n} on the {dep.name} menu
          </button>
        ))}
        {(showOff ? off : live).length === 0 && (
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
          venueId={venueId}
          dish={open}
          currency={currency}
          known={known}
          canEdit={canEdit}
          departments={split ? departments : undefined}
          onSaved={saved}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
