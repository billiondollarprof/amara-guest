// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/orders/PhoneOrder.tsx: an order taken when a guest rings. Pick the
 * dishes from the department's own menu, see what they come to, send it. The
 * order joins Requests like one from the TV, and goes on the guest's bill
 * when it is served.
 *
 * Why: Anthony, 2026-12-21 (REVIEW B6, I5): staff add items themselves only
 * when the guest rings, from their own department's menu. The front desk
 * may take one for the kitchen or for the bar.
 *
 * Never: type a price; offer another department's dishes to a department;
 * send one order twice for two quick taps (the button waits, and the
 * database refuses the same order within 30 seconds).
 */
'use client'

import { useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { findDishes, formatPrice } from '@amara/shared'
import type { Job } from '@/lib/menu/departments'
import { DishCounts, useOffered, withCount, type Counts } from '@/lib/requests/DishCounts'
import own from '@/lib/requests/serve.module.css'
import { FloatingWindow, floatingStyles as styles } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import { phoneOrder } from './data'

type Props = {
  db: SupabaseClient
  venueId: string
  currency: string
  stayId: string
  // No name when it is taken from Requests, which name the room only.
  guest: string | null
  room: string
  // The departments this person may order from; two show a choice.
  jobs: { job: Job; name: string }[]
  onSent: (line: string) => void
  onCancel: () => void
}

// A short menu is read whole; a longer one gets a search.
const FIND_FROM = 7

export function PhoneOrder(props: Props) {
  const { jobs } = props
  const [job, setJob] = useState<Job>(jobs[0]!.job)
  return <Picker key={job} {...props} job={job} onJob={setJob} />
}

function Picker({
  db,
  venueId,
  currency,
  stayId,
  guest,
  room,
  jobs,
  job,
  onJob,
  onSent,
  onCancel,
}: Props & { job: Job; onJob: (j: Job) => void }) {
  const { dishes, problem: menuProblem } = useOffered(db, venueId, job)
  const [count, setCount] = useState<Counts>(new Map())
  const [find, setFind] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps send once.
  const running = useRef(false)

  // ===== 1. What is picked =================================================
  const picked = (dishes ?? []).filter((d) => count.has(d.id))
  const total = picked.reduce((sum, d) => sum + (d.price_minor ?? 0) * (count.get(d.id) ?? 0), 0)
  const shown = find.trim() ? findDishes(dishes ?? [], find) : (dishes ?? [])
  const name = jobs.find((j) => j.job === job)?.name ?? ''

  // ===== 2. Send it, once ==================================================
  async function send() {
    if (running.current) return
    if (picked.length === 0) return setProblem('Please pick at least one thing.')
    if (picked.length > 20) return setProblem('One order holds 20 dishes. Send the rest after it.')
    running.current = true
    setBusy(true)
    setProblem(null)
    const items = picked.map((d) => ({ dish: d.id, qty: count.get(d.id) ?? 0 }))
    const answer = await phoneOrder(db, stayId, job, items)
    running.current = false
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSent(`Order sent to the ${name}. It goes on the bill when it is served.`)
  }

  return (
    <FloatingWindow
      title={`Order for ${guest ?? room}`}
      why={guest ? `Room ${room}, from the ${name} menu.` : `From the ${name} menu.`}
      busy={busy}
      onClose={onCancel}
    >
      {jobs.length > 1 && (
        <div className={`${panels.choices} ${own.centred}`} role="group" aria-label="Which menu">
          {jobs.map((j) => (
            <button
              key={j.job}
              type="button"
              className={`${panels.choice} ${j.job === job ? panels.choiceOn : ''}`}
              aria-pressed={j.job === job}
              disabled={busy}
              onClick={() => onJob(j.job)}
            >
              {j.name}
            </button>
          ))}
        </div>
      )}
      {!dishes && !menuProblem && <p className={panels.quiet}>Loading the menu…</p>}
      {dishes && dishes.length === 0 && (
        <p className={panels.quiet}>Nothing with a price on this menu yet.</p>
      )}
      {dishes && dishes.length >= FIND_FROM && (
        <input
          type="search"
          className={panels.field}
          aria-label="Find a dish"
          placeholder="Find a dish"
          value={find}
          autoComplete="off"
          onChange={(e) => setFind(e.target.value)}
        />
      )}
      {dishes && dishes.length > 0 && shown.length === 0 && (
        <p className={panels.quiet}>Nothing here matches “{find.trim()}”.</p>
      )}
      {shown.length > 0 && (
        <DishCounts
          label="The menu"
          dishes={shown}
          count={count}
          currency={currency}
          busy={busy}
          onCount={(id, n) => {
            setProblem(null)
            setCount((now) => withCount(now, id, n))
          }}
        />
      )}
      {picked.length > 0 && (
        <div className={own.summary}>
          <p>{picked.map((d) => `${count.get(d.id)}\u00a0×\u00a0${d.name}`).join(', ')}</p>
          <b>{formatPrice(total, currency)}</b>
        </div>
      )}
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
          disabled={busy || !dishes || dishes.length === 0}
          onClick={() => void send()}
        >
          {busy ? 'Sending…' : 'Send the order'}
        </button>
      </div>
    </FloatingWindow>
  )
}
