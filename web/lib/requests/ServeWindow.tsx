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

import { useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '@amara/shared'
import { FloatingWindow, floatingStyles as styles } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import { DishCounts, useOffered, withCount } from './DishCounts'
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
  // Only this request's department: the bar ticks drinks, the kitchen food.
  const { dishes, problem: menuProblem } = useOffered(
    db,
    venueId,
    request.kind === 'bar_service' ? 'bar' : 'kitchen',
  )
  // What the guest ordered on the TV, ticked to start with.
  const [count, setCount] = useState<Map<string, number>>(
    () => new Map((request.items ?? []).map((i) => [i.dish, Math.min(20, i.qty)])),
  )
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps run once.
  const running = useRef(false)

  // ===== 1. What is ticked, and what it comes to ===========================
  // Counted from the dishes on offer, so one taken off the menu never counts.
  const picked = (dishes ?? []).filter((d) => count.has(d.id))
  const total = picked.reduce((sum, d) => sum + (d.price_minor ?? 0) * (count.get(d.id) ?? 0), 0)

  // ===== 2. Done ===========================================================
  async function go() {
    if (running.current) return
    running.current = true
    setBusy(true)
    setProblem(null)
    const items = picked.map((d) => ({ dish: d.id, qty: count.get(d.id) ?? 0 }))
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
      {!dishes && !menuProblem && <p className={panels.quiet}>Loading the menu…</p>}
      {dishes && dishes.length === 0 && (
        <p className={panels.quiet}>No dishes with a price on the Menu yet.</p>
      )}
      {dishes && dishes.length > 0 && (
        <DishCounts
          label="Dishes sent"
          dishes={dishes}
          count={count}
          currency={currency}
          busy={busy}
          onCount={(id, n) => setCount((now) => withCount(now, id, n))}
        />
      )}
      <p className={own.total}>
        <span>On the bill</span>
        <b>{total ? formatPrice(total, currency) : 'Nothing'}</b>
      </p>
      {(problem ?? menuProblem) && (
        <p className={styles.problem} role="alert">
          {problem ?? menuProblem}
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
