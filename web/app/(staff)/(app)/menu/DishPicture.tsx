// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/DishPicture.tsx: a dish's own picture, where the dish is entered: add
 * one, change it, take it off. The TVs in the restaurant and the bar show it.
 *
 * Why: Anthony, 2026-12-30: until the restaurant adds its own, our food
 * pictures play; "if they upload their own, our own will not show."
 *
 * Never: ask twice for a picture the hotel has (addPhoto finds it).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readDish, saveDish, type Dish } from '@/lib/menu/data'
import { addPhoto, photoAddress } from '@/lib/venues/photos'
import { nudgeTvs } from '@/lib/stays/nudge'
import styles from '@/lib/ui/panels.module.css'
import own from './menu.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  dish: Dish
  onSaved: (dish: Dish) => void
}

export function DishPicture({ db, venueId, dish, onSaved }: Props) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const key = dish.photo && !dish.photo.archived_at ? dish.photo.object_key : null

  async function run(change: () => Promise<{ problem: string | null }>) {
    setBusy(true)
    setProblem(null)
    const answer = await change()
    const now = answer.problem === null ? await readDish(db, dish.id) : null
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    if (now?.data) onSaved(now.data)
    nudgeTvs(db, venueId)
  }

  return (
    <div className={own.dishPicture}>
      {key && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoAddress(key)} alt={dish.name} />
      )}
      <div className={own.dishTools}>
        <label className={`${styles.choice} ${own.pickFile}`} aria-disabled={busy}>
          {busy ? 'Saving the picture…' : key ? 'Change it' : 'Add a picture'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void run(() => addPhoto(db, venueId, file, { dish: dish.id }))
            }}
          />
        </label>
        {key && (
          <button
            type="button"
            className={styles.choice}
            disabled={busy}
            onClick={() => void run(() => saveDish(db, dish.id, { photo_id: null }))}
          >
            Remove it
          </button>
        )}
      </div>
      {problem ? (
        <p className={`${styles.problem} ${own.dishProblem}`} role="alert">
          {problem}
        </p>
      ) : (
        !key && !busy && <p className={styles.quiet}>It shows on the TVs beside the menu.</p>
      )}
    </div>
  )
}
