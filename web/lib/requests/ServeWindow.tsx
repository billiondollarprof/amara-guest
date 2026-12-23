// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * ServeWindow.tsx: a guest's order, opened from Requests. One that came with
 * its dishes opens as the order (OrderWindow). One with none, sent by a TV
 * whose hotel has no menu on it, says to call the room, then takes the order
 * from the menu (lib/orders/PhoneOrder.tsx).
 *
 * Why: Anthony, 2026-12-23: an order arrives with what the guest chose.
 * Staff never build a guest's order again from a list of the whole menu, and
 * never see one with everything at 0.
 *
 * Never: offer counts to tick for an order the guest already made; leave the
 * empty request waiting beside the order taken for it.
 */
'use client'

import { useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PhoneOrder } from '@/lib/orders/PhoneOrder'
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

export function ServeWindow(props: Props) {
  return props.request.items?.length ? <OrderWindow {...props} /> : <CallWindow {...props} />
}

function CallWindow({ db, venueId, currency, request, onDone, onCancel, onChanged }: Props) {
  // asked: call the room. taking: the menu is open. sent: the order went,
  // only the empty request is left to close.
  const [step, setStep] = useState<'asked' | 'taking' | 'sent'>('asked')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps run once.
  const running = useRef(false)
  const bar = request.kind === 'bar_service'
  const room = roomWords(request.room)

  // ===== 1. Close the empty request, with nothing on the bill ==============
  async function close() {
    if (running.current) return
    running.current = true
    setBusy(true)
    setProblem(null)
    const answer = await serveRequest(db, request.id, [])
    running.current = false
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onChanged?.()
    onDone(answer.data)
  }

  // ===== 2. The order, from this department's own menu =====================
  if (step === 'taking')
    return (
      <PhoneOrder
        db={db}
        venueId={venueId}
        currency={currency}
        stayId={request.stay_id}
        guest={null}
        room={room}
        jobs={[bar ? { job: 'bar', name: 'Bar' } : { job: 'kitchen', name: 'Kitchen' }]}
        onSent={() => {
          setStep('sent')
          void close()
        }}
        onCancel={() => setStep('asked')}
      />
    )

  // ===== 3. Call the room ==================================================
  return (
    <FloatingWindow
      title={step === 'sent' ? 'Order sent' : `${room} wants to order`}
      why={
        step === 'sent'
          ? `${room}. The order is on the list. Close the request it came from.`
          : `They asked for ${bar ? 'drinks' : 'room service'} on the TV. Call the room, then take the order.`
      }
      busy={busy}
      onClose={onCancel}
    >
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {step === 'sent' ? (
        <div className={styles.buttons}>
          <button type="button" className={styles.go} disabled={busy} onClick={() => void close()}>
            {busy ? 'Closing…' : 'Close the request'}
          </button>
        </div>
      ) : (
        <>
          <p className={own.nothing}>
            <button
              type="button"
              className={panels.link}
              disabled={busy}
              onClick={() => void close()}
            >
              {busy ? 'Closing…' : 'They want nothing, close it'}
            </button>
          </p>
          <div className={styles.buttons}>
            <button type="button" className={styles.button} disabled={busy} onClick={onCancel}>
              Cancel
            </button>
            <button
              type="button"
              className={styles.go}
              disabled={busy}
              onClick={() => {
                setProblem(null)
                setStep('taking')
              }}
            >
              Take the order
            </button>
          </div>
        </>
      )}
    </FloatingWindow>
  )
}
