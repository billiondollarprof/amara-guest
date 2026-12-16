// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * GoldPanel.tsx: the Gold List. Guests on their third visit or
 * later, most visits first, with when they last came.
 *
 * Why: the front desk should know a returning guest before they reach the
 * desk. The TV already greets them as Gold List; staff see the same list.
 *
 * Never: show a guest from another venue (RLS), or any guest who is not on
 * the Gold List.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { goldList, type GoldGuest } from '@/lib/stays/data'
import styles from '@/lib/ui/panels.module.css'
import own from './gold.module.css'
import { keptNow } from '@/lib/early/kept'
import { Cut } from '@/lib/ui/Cut'

type Props = { db: SupabaseClient; venueId: string; timezone: string }

function day(iso: string | null, timezone: string): string {
  if (!iso) return ''
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: timezone }).format(
    new Date(iso),
  )
}

export function GoldPanel({ db, venueId, timezone }: Props) {
  const [guests, setGuests] = useState<GoldGuest[] | null>(() =>
    keptNow<GoldGuest[]>('gold', venueId),
  )
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    const answer = await goldList(db, venueId)
    if (answer.problem !== null) setProblem(answer.problem)
    else setGuests(answer.data)
  }, [db, venueId])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  if (problem)
    return (
      <p className={styles.problem} role="alert">
        {problem}{' '}
        <button type="button" className={styles.link} onClick={() => void load()}>
          Try again
        </button>
      </p>
    )
  if (!guests) return <p className={styles.quiet}>Loading the Gold List…</p>

  return (
    <section className={styles.panel} aria-label="Gold List">
      <h2 className={styles.panelTitle}>
        {guests.length} {guests.length === 1 ? 'guest' : 'guests'}
      </h2>
      {guests.length === 0 ? (
        <p className={styles.quiet}>Nobody yet. The first guest joins on a third visit.</p>
      ) : (
        <ul className={own.list}>
          {guests.map((g) => (
            <li key={g.id} className={own.item}>
              <Cut className={own.itemName}>{g.name}</Cut>
              <span className={own.itemMeta}>
                {g.visit_count} visits · last stay {day(g.last_stay_at, timezone)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
