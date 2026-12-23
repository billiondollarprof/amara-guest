// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/GuestWindow.tsx: one guest's stay in a floating window: their
 * phone, when they came, the day they leave (and changing it), what they
 * asked for, the bill (BillLines), and two buttons: Take an order and Add to
 * the bill. Adding and paying (PayPage.tsx) each take the window over.
 *
 * Why: Anthony, 2026-12-14 (request 31), as Rhema shows a patient's bill:
 * what it costs, what was paid, what is left, and who took each payment.
 * 2026-12-23: fewer buttons; the discount belongs to Take a payment, and the
 * receipt comes after a payment, by itself.
 *
 * Admin access may also take a wrong payment or charge off the bill, with
 * the PIN; it goes to the Removed list and can be put back (request 29).
 *
 * Check out happens here too (CheckOutWindow.tsx): the bill, the payment if
 * anything is owed, then the PIN. Only admin access lets a guest leave
 * owing, and it is logged (HOTEL-OPS.md item 2; the database refuses anyone
 * else). The front desk may also take an order by phone, for the kitchen or
 * the bar. The windows that need the PIN are in GuestAsks.tsx.
 *
 * Never: take a payment twice for one tap (the database refuses a repeat
 * within 3 minutes too); change a stay of a guest who has left.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PhoneOrder } from '@/lib/orders/PhoneOrder'
import { AREAS } from '@/lib/stays/charges'
import { setCheckout } from '@/lib/stays/payments'
import { useWaiting } from '@/lib/requests/waiting'
import type { Venue } from '@/lib/venues/data'
import { BillLines } from './BillLines'
import { ChargeForm } from './ChargeForm'
import { GuestAsks, type Ask } from './GuestAsks'
import { PayPage } from './PayPage'
import { StayFacts } from './StayFacts'
import { StayRequests } from './StayRequests'
import { dayWords, type GuestInHouse } from './useInHouse'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

// The two that sell from a menu, for an order by phone.
const SELLERS = AREAS.flatMap((a) =>
  a.key === 'kitchen' || a.key === 'bar' ? [{ job: a.key, name: a.label }] : [],
)

type Props = {
  db: SupabaseClient
  venue: Venue
  guest: GuestInHouse
  // Admin access: may take a wrong payment or charge off the bill, and let
  // a guest leave owing.
  canEdit: boolean
  // Front desk or admin access: may extend, take payments and check out.
  // A supervisor without admin access only looks (BUILD A.1).
  canDesk?: boolean
  // Loads the bills again; settles when they are in.
  onChanged: () => Promise<void>
  // The guest has left: the list says so and drops them.
  onCheckedOut: (name: string) => void
  onClose: () => void
}

export function GuestWindow({
  db,
  venue,
  guest,
  canEdit,
  canDesk = true,
  onChanged,
  onCheckedOut,
  onClose,
}: Props) {
  const { stay, bill } = guest
  // What is open in place of the buttons: a form, or nothing.
  const [form, setForm] = useState<'pay' | 'charge' | null>(null)
  // What is asked in the middle: the receipt, check out, or a PIN.
  const [ask, setAsk] = useState<Ask | null>(null)
  const [ordering, setOrdering] = useState(false)
  const [ordered, setOrdered] = useState(0)
  // Paying was a step of checking out: go back to it after.
  const [leaving, setLeaving] = useState(false)
  const waiting = useWaiting()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  // A form takes the window over: start at its top.
  const box = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    box.current?.scrollTo({ top: 0 })
  }, [form])
  // Escape closes the window, as people expect.
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose, busy])

  async function changeCheckout(day: string) {
    if (!day || day === stay.expected_checkout) return
    setBusy(true)
    setProblem(null)
    setSaved(null)
    const answer = await setCheckout(db, stay.id, day)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    setSaved(`Leaving ${dayWords(day)}.`)
    void onChanged()
  }

  // Something is opening: the last message goes.
  function clear() {
    setSaved(null)
    setProblem(null)
  }
  function open(next: 'pay' | 'charge') {
    clear()
    setForm(next)
  }
  function askFor(next: Ask) {
    clear()
    setForm(null)
    setLeaving(false)
    setAsk(next)
  }
  // Something was saved: say so, and load the bill again.
  function done(line: string) {
    setForm(null)
    setAsk(null)
    setSaved(line)
    void onChanged()
  }

  return (
    <div className={styles.backdrop} onClick={() => !busy && onClose()}>
      <div
        ref={box}
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="guest-window-title" className={styles.panelTitle}>
          {stay.guest.name}
        </h2>
        {form ? (
          <p className={own.under}>
            {form === 'pay' ? 'Take a payment' : 'Add to the bill'}, room{' '}
            {guest.room?.number ?? '?'}
          </p>
        ) : (
          <>
            <StayFacts
              venue={venue}
              guest={guest}
              canChange={canDesk}
              busy={busy}
              onDay={(day) => void changeCheckout(day)}
            />
            <StayRequests key={ordered} db={db} stayId={stay.id} timezone={venue.timezone} />
            <BillLines
              venue={venue}
              guest={guest}
              canEdit={canEdit}
              busy={busy}
              onRemoveCharge={(charge) => askFor({ kind: 'charge', charge })}
              onRemovePayment={(payment) => askFor({ kind: 'payment', payment })}
            />
            {canDesk && (
              <div className={own.two}>
                <button
                  type="button"
                  className={own.secondary}
                  disabled={busy}
                  onClick={() => {
                    clear()
                    setOrdering(true)
                  }}
                >
                  Take an order
                </button>
                <button
                  type="button"
                  className={own.secondary}
                  disabled={busy}
                  onClick={() => open('charge')}
                >
                  Add to the bill
                </button>
              </div>
            )}
          </>
        )}

        {form === 'charge' ? (
          <ChargeForm
            db={db}
            stayId={stay.id}
            guestName={stay.guest.name}
            currency={venue.currency}
            onDone={done}
            onCancel={() => setForm(null)}
          />
        ) : form === 'pay' ? (
          <PayPage
            db={db}
            venue={venue}
            guest={guest}
            onChanged={onChanged}
            onPaid={(line) => {
              setForm(null)
              setSaved(line)
              // The receipt, once the payment is on it; or back to check out.
              void Promise.resolve(onChanged()).then(() => {
                setAsk(leaving ? { kind: 'leave' } : { kind: 'receipt', said: line })
                setLeaving(false)
              })
            }}
            onCancel={() => {
              setForm(null)
              setLeaving(false)
            }}
          />
        ) : (
          <div className={own.foot}>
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
            <div className={`${styles.windowActions} ${own.mainActions}`}>
              <button type="button" className={styles.link} disabled={busy} onClick={onClose}>
                Close
              </button>
              {canDesk && (
                <>
                  <button
                    type="button"
                    className={own.secondary}
                    disabled={busy}
                    onClick={() => askFor({ kind: 'leave' })}
                  >
                    Check out
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy}
                    onClick={() => open('pay')}
                  >
                    Take a payment
                  </button>
                </>
              )}
            </div>
          </div>
        )}
        {ordering && (
          <PhoneOrder
            db={db}
            venueId={venue.id}
            currency={venue.currency}
            stayId={stay.id}
            guest={stay.guest.name}
            room={guest.room?.number ?? '?'}
            jobs={SELLERS}
            onSent={(line) => {
              setOrdering(false)
              setSaved(line)
              setOrdered((n) => n + 1)
              void waiting.reload()
            }}
            onCancel={() => setOrdering(false)}
          />
        )}
        {ask && (
          <GuestAsks
            db={db}
            venue={venue}
            guest={guest}
            canEdit={canEdit}
            ask={ask}
            onAsk={setAsk}
            onPay={() => {
              setAsk(null)
              open('pay')
              setLeaving(true)
            }}
            onSaved={done}
            onCheckedOut={onCheckedOut}
          />
        )}
      </div>
    </div>
  )
}
