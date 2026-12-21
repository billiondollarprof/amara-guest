// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * ServeWindow.tsx: room service sent. The kitchen ticks the dishes from the
 * hotel's menu and how many of each; the app adds them up; Done puts each
 * dish on the guest's bill at the menu's price and marks the request done.
 *
 * Why: Anthony, 2026-12-16: "Food given without payment is entered by the
 * kitchen, so front desk sees the balance." Rhema's shape: the pharmacy
 * dispenses and the drugs go on the bill (components/work/PharmacyCard.tsx).
 * Used on Home and on Requests, so it lives here. An order from the TV's
 * menu comes ticked already (HOTEL-OPS.md item 4); the kitchen changes it
 * to what really went up.
 *
 * Never: let a price be typed (the menu's price is used, and the database
 * checks it); offer a sold out dish or one with no price; charge twice for
 * two quick taps (the button waits, and the database marks it once).
 */
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '@amara/shared'
import { listDishes, type Dish } from '@/lib/menu/data'
import { Cut } from '@/lib/ui/Cut'
import { FloatingWindow, floatingStyles as styles } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import { OrderWindow } from './OrderWindow'
import { serveRequest, roomWords, type GuestRequest } from './data'
import own from './serve.module.css'

export type Props = {
  db: SupabaseClient
  venueId: string
  currency: string
  request: GuestRequest
  onDone: (doneAt: string) => void
  onCancel: () => void
  // The order moved a stage or a dish was marked: lists may refresh.
  onChanged?: () => void
}

// An order that arrived with its dishes (the TV, later a phone call) opens
// as the order window; one with none is ticked from the menu.
export function ServeWindow(props: Props) {
  return props.request.items && props.request.items.length > 0 ? (
    <OrderWindow {...props} />
  ) : (
    <TickWindow {...props} />
  )
}

function TickWindow({ db, venueId, currency, request, onDone, onCancel }: Props) {
  const [dishes, setDishes] = useState<Dish[] | null>(null)
  // What the guest ordered on the TV, ticked to start with.
  const [count, setCount] = useState<Map<string, number>>(
    () => new Map((request.items ?? []).map((i) => [i.dish, Math.min(20, i.qty)])),
  )
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps run once.
  const running = useRef(false)

  // ===== 1. The menu: dishes with a price that are not sold out ============
  useEffect(() => {
    void listDishes(db, venueId).then((answer) => {
      if (answer.problem !== null) setProblem(answer.problem)
      else {
        const on = answer.data.filter(
          (d) =>
            !d.archived_at &&
            !d.sold_out &&
            (d.price_minor ?? 0) > 0 &&
            // Only this request's department: the bar ticks drinks, the
            // kitchen food (20261216190000_departments).
            (d.department ?? 'kitchen') === (request.kind === 'bar_service' ? 'bar' : 'kitchen'),
        )
        setDishes(on)
        // A dish ordered but since taken off the menu cannot be ticked.
        setCount((now) => new Map([...now].filter(([id]) => on.some((d) => d.id === id))))
      }
    })
  }, [db, venueId, request.kind])

  const total = useMemo(
    () => (dishes ?? []).reduce((sum, d) => sum + (d.price_minor ?? 0) * (count.get(d.id) ?? 0), 0),
    [dishes, count],
  )
  const set = (id: string, n: number) =>
    setCount((now) => {
      const next = new Map(now)
      if (n <= 0) next.delete(id)
      else next.set(id, Math.min(20, n))
      return next
    })

  // ===== 2. Done ===========================================================
  async function go() {
    if (running.current) return
    running.current = true
    setBusy(true)
    setProblem(null)
    const items = [...count.entries()].map(([dish, qty]) => ({ dish, qty }))
    const answer = await serveRequest(db, request.id, items)
    running.current = false
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onDone(answer.data)
  }

  return (
    <FloatingWindow
      title="Room service sent"
      why={`${roomWords(request.room)}. Tick what went up; each goes on the guest's bill.`}
      busy={busy}
      onClose={onCancel}
    >
      {!dishes && !problem && <p className={panels.quiet}>Loading the menu…</p>}
      {dishes && dishes.length === 0 && (
        <p className={panels.quiet}>No dishes with a price on the Menu yet.</p>
      )}
      {dishes && dishes.length > 0 && (
        <ul className={own.dishes} aria-label="Dishes sent">
          {dishes.map((d) => {
            const n = count.get(d.id) ?? 0
            return (
              <li key={d.id} className={n ? own.picked : undefined}>
                <Cut className={own.name}>{d.name}</Cut>
                <span className={own.price}>{formatPrice(d.price_minor ?? 0, currency)}</span>
                <span className={own.count}>
                  <button
                    type="button"
                    className={own.step}
                    aria-label={`One less ${d.name}`}
                    disabled={!n || busy}
                    onClick={() => set(d.id, n - 1)}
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
                    onClick={() => set(d.id, n + 1)}
                  >
                    +
                  </button>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      <p className={own.total}>
        <span>On the bill</span>
        <b>{total ? formatPrice(total, currency) : 'Nothing'}</b>
      </p>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.buttons}>
        <button type="button" className={styles.button} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className={styles.go}
          disabled={busy || !dishes}
          onClick={() => void go()}
        >
          {busy ? 'Saving…' : total ? 'Done, put on the bill' : 'Done, nothing to charge'}
        </button>
      </div>
    </FloatingWindow>
  )
}
