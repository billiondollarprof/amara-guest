// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * OrderWindow.tsx: a guest's order from the TV, as the kitchen or bar sees
 * it. Exactly what the guest chose, with the counts the guest chose, which
 * nobody here changes. A dish that cannot be supplied is marked "Can't
 * supply" and is not charged. The order moves New, In progress, Ready, and
 * Served puts what was ordered, less the dishes marked, on the guest's bill.
 *
 * Why: Anthony, 2026-12-21 (REVIEW I5): the old window let the kitchen tick
 * and count, which is wrong for an order the guest already made. The stages
 * are the ones hotels use (REVIEW I9).
 *
 * Never: edit a count; charge a dish marked Can't supply; let two quick taps
 * serve twice (the button waits and the database marks it once).
 */
'use client'

import { useRef, useState } from 'react'
import { FloatingWindow, floatingStyles as styles } from '@/lib/ui/FloatingWindow'
import { cantRequest, roomWords, serveRequest, stageRequest } from './data'
import type { Props } from './ServeWindow'
import own from './serve.module.css'

const STAGE_WORDS = { new: 'New', in_progress: 'In progress', ready: 'Ready' } as const

export function OrderWindow({ db, request, onDone, onCancel, onChanged }: Props) {
  const [stage, setStage] = useState(request.stage ?? 'new')
  const [cant, setCant] = useState<string[]>(request.cant ?? [])
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps run once.
  const running = useRef(false)
  const items = request.items ?? []
  const all = items.length > 0 && items.every((i) => cant.includes(i.dish))

  async function run(work: () => Promise<string | null>) {
    if (running.current) return
    running.current = true
    setBusy(true)
    setProblem(null)
    const said = await work()
    running.current = false
    setBusy(false)
    if (said) setProblem(said)
  }

  const toggle = (dish: string) =>
    run(async () => {
      const answer = await cantRequest(db, request.id, dish, !cant.includes(dish))
      if (answer.problem !== null) return answer.problem
      setCant(answer.data)
      onChanged?.()
      return null
    })
  const move = (to: 'in_progress' | 'ready') =>
    run(async () => {
      const answer = await stageRequest(db, request.id, to)
      if (answer.problem !== null) return answer.problem
      setStage(to)
      onChanged?.()
      return null
    })
  const serve = () =>
    run(async () => {
      const answer = await serveRequest(db, request.id, [])
      if (answer.problem !== null) return answer.problem
      onDone(answer.data)
      return null
    })

  return (
    <FloatingWindow
      title={`Order: ${STAGE_WORDS[stage]}`}
      why={`${roomWords(request.room)}. This is what the guest ordered. Mark anything you cannot supply; it is not charged.`}
      busy={busy}
      onClose={onCancel}
    >
      <ul className={`${own.dishes} ${own.order}`} aria-label="The order">
        {items.map((d) => {
          const off = cant.includes(d.dish)
          return (
            <li key={d.dish} className={off ? own.off : undefined}>
              <span className={own.name}>{d.name}</span>
              <span className={own.price}>{off ? 'Not charged' : ''}</span>
              <span className={own.count}>
                <b>{`× ${d.qty}`}</b>
                <button
                  type="button"
                  className={`${own.cant} ${off ? own.cantOn : ''}`}
                  aria-pressed={off}
                  aria-label={`Can't supply ${d.name}`}
                  disabled={busy}
                  onClick={() => void toggle(d.dish)}
                >
                  Can&rsquo;t supply
                </button>
              </span>
            </li>
          )
        })}
      </ul>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.buttons}>
        <button type="button" className={styles.button} disabled={busy} onClick={onCancel}>
          Close
        </button>
        {stage === 'new' && (
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={() => void move('in_progress')}
          >
            Start
          </button>
        )}
        {stage !== 'ready' && (
          <button
            type="button"
            className={styles.button}
            disabled={busy}
            onClick={() => void move('ready')}
          >
            Ready
          </button>
        )}
        <button type="button" className={styles.go} disabled={busy} onClick={() => void serve()}>
          {busy ? 'Saving…' : all ? 'Served, nothing to charge' : 'Served, put on the bill'}
        </button>
      </div>
    </FloatingWindow>
  )
}
