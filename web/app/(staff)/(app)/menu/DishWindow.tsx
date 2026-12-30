// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/DishWindow.tsx: the floating window for one dish: change it, mark
 * it sold out (or back on), take it off the menu (or put it back).
 *
 * Why: Rhema's rule (2026-12-02): anything that asks "are you sure" is a
 * window in the middle that blocks the page. Sold out is one tap, because
 * it happens in the middle of service; taking a dish off asks first.
 *
 * Never: delete a dish. Taking it off archives it, so it can come back.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { priceForEditing } from '@amara/shared'
import { saveDish, type Dish, type DishChanges } from '@/lib/menu/data'
import type { Department } from '@/lib/menu/departments'
import { DishPicture } from './DishPicture'
import { DishFields, readyDish, type DishTyped } from './DishFields'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './menu.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  dish: Dish
  currency: string
  known: string[]
  canEdit: boolean
  departments?: Department[]
  onSaved: (dish: Dish) => void
  onClose: () => void
}

export function DishWindow(props: Props) {
  const { db, venueId, dish, currency, known, canEdit, departments, onSaved, onClose } = props
  const [typed, setTyped] = useState<DishTyped>({
    section: dish.section,
    name: dish.name,
    price: priceForEditing(dish.price_minor),
    note: dish.note ?? '',
    ...(departments ? { department: dish.department ?? 'kitchen' } : {}),
  })
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  // Escape closes the window, as people expect.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  async function save(changes: DishChanges) {
    setBusy(true)
    setProblem(null)
    const answer = await saveDish(db, dish.id, changes)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSaved(answer.data)
    onClose()
  }

  function saveDetails(event: React.FormEvent) {
    event.preventDefault()
    const ready = readyDish(typed)
    if (typeof ready === 'string') return setProblem(ready)
    void save(ready)
  }

  const archived = dish.archived_at !== null
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dish-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        <form onSubmit={saveDetails} noValidate>
          <h2 id="dish-window-title" className={styles.panelTitle}>
            {dish.name}
          </h2>
          {canEdit && !archived && (
            <button
              type="button"
              className={`${styles.choice} ${dish.sold_out ? styles.choiceOn : ''}`}
              aria-pressed={dish.sold_out}
              disabled={busy}
              onClick={() => void save({ sold_out: !dish.sold_out })}
            >
              {dish.sold_out ? 'Sold out: tap when it is back' : 'Mark sold out for now'}
            </button>
          )}
          {canEdit && !archived && (
            <DishPicture db={db} venueId={venueId} dish={dish} onSaved={onSaved} />
          )}
          <DishFields
            typed={typed}
            known={known}
            currency={currency}
            departments={departments}
            disabled={!canEdit || archived}
            onChange={setTyped}
          />
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          <div className={styles.windowActions}>
            {canEdit && !archived && (
              <button
                type="button"
                className={`${styles.link} ${own.takeOff}`}
                onClick={() => setConfirming(true)}
              >
                Take off the menu
              </button>
            )}
            {canEdit && archived && (
              <button
                type="button"
                className={styles.link}
                disabled={busy}
                onClick={() => void save({ archived_at: null })}
              >
                Put it back on the menu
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
        {confirming && (
          <ConfirmWindow
            title={`Take ${dish.name} off the menu?`}
            why="Your screens stop showing it. It stays in Taken off, and you can put it back at any time."
            action="Take it off"
            doing="Taking off…"
            danger
            run={async () => {
              const answer = await saveDish(db, dish.id, { archived_at: new Date().toISOString() })
              if (answer.problem !== null) return answer.problem
              onSaved(answer.data)
              return null
            }}
            onDone={onClose}
            onCancel={() => setConfirming(false)}
          />
        )}
      </div>
    </div>
  )
}
