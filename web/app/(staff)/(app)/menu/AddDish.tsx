// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/AddDish.tsx: add one dish to the menu. The section stays picked
 * after a save, so a whole section goes in one dish after another.
 *
 * Why: a restaurant should put its menu in over a coffee, not an afternoon.
 *
 * Never: add a dish twice for one tap (the button waits for the save).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { addDish, type Dish } from '@/lib/menu/data'
import type { Department, Job } from '@/lib/menu/departments'
import { DishFields, readyDish, type DishTyped } from './DishFields'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  currency: string
  known: string[]
  nextOrder: number
  // A hotel: its departments, and the one on screen (the dish starts there).
  departments?: Department[]
  job?: Job
  onAdded: (dish: Dish) => void
}

const EMPTY: DishTyped = { section: 'Mains', name: '', price: '', note: '' }

export function AddDish(props: Props) {
  const { db, venueId, currency, known, nextOrder, departments, job, onAdded } = props
  const [typed, setTyped] = useState<DishTyped>({
    ...EMPTY,
    ...(job ? { department: job, section: job === 'bar' ? 'Drinks' : 'Mains' } : {}),
  })
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setSaved(null)
    const dish = readyDish(typed)
    if (typeof dish === 'string') return setProblem(dish)
    setBusy(true)
    setProblem(null)
    const answer = await addDish(db, venueId, { ...dish, sort_order: nextOrder })
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onAdded(answer.data)
    setSaved(`${answer.data.name} added to ${answer.data.section}.`)
    setTyped({ ...EMPTY, section: dish.section, department: typed.department })
  }

  return (
    <form className={styles.panel} onSubmit={save} noValidate>
      <h2 className={styles.panelTitle}>Add a dish</h2>
      <DishFields
        typed={typed}
        known={known}
        currency={currency}
        departments={departments}
        onChange={setTyped}
      />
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
        {busy ? 'Adding…' : 'Add the dish'}
      </button>
    </form>
  )
}
