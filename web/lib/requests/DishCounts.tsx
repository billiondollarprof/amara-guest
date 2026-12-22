// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * DishCounts.tsx: the dishes on offer, each with − and + and how many. Used
 * by the window that sends room service (ServeWindow) and by an order taken
 * on the phone (lib/orders/PhoneOrder.tsx), so both look and work the same.
 * useOffered loads the dishes one department can sell now.
 *
 * Never: offer a dish that is sold out, off the menu or without a price;
 * offer another department's; go past 20 of one dish.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '@amara/shared'
import { listDishes, type Dish } from '@/lib/menu/data'
import type { Job } from '@/lib/menu/departments'
import own from './serve.module.css'

export type Counts = Map<string, number>

export function withCount(now: Counts, id: string, n: number): Counts {
  const next = new Map(now)
  if (n <= 0) next.delete(id)
  else next.set(id, Math.min(20, n))
  return next
}

export function useOffered(db: SupabaseClient, venueId: string, job: Job) {
  const [menu, setMenu] = useState<Dish[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    void listDishes(db, venueId).then((answer) => {
      if (answer.problem !== null) setProblem(answer.problem)
      else setMenu(answer.data)
    })
  }, [db, venueId])
  const dishes =
    menu?.filter(
      (d) =>
        !d.archived_at &&
        !d.sold_out &&
        (d.price_minor ?? 0) > 0 &&
        (d.department ?? 'kitchen') === job,
    ) ?? null
  return { dishes, problem }
}

type Props = {
  label: string
  dishes: Dish[]
  count: Counts
  currency: string
  busy: boolean
  onCount: (id: string, n: number) => void
}

export function DishCounts({ label, dishes, count, currency, busy, onCount }: Props) {
  return (
    <ul className={own.dishes} aria-label={label}>
      {dishes.map((d) => {
        const n = count.get(d.id) ?? 0
        return (
          <li key={d.id} className={n ? own.picked : undefined}>
            <span className={own.name}>{d.name}</span>
            <span className={own.price}>{formatPrice(d.price_minor ?? 0, currency)}</span>
            <span className={own.count}>
              <button
                type="button"
                className={own.step}
                aria-label={`One less ${d.name}`}
                disabled={!n || busy}
                onClick={() => onCount(d.id, n - 1)}
              >
                −
              </button>
              <b aria-live="polite" aria-label={`${n} ${d.name}`}>
                {n}
              </b>
              <button
                type="button"
                className={own.step}
                aria-label={`One more ${d.name}`}
                disabled={n >= 20 || busy}
                onClick={() => onCount(d.id, n + 1)}
              >
                +
              </button>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
