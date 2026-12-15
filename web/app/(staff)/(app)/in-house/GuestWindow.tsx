// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/GuestWindow.tsx: one guest's stay in a floating window: their
 * phone, when they came, when they are due out (and changing it), the bill,
 * the payments so far, and taking a payment.
 *
 * Why: Anthony, 2026-12-14 (request 31), as Rhema shows a patient's bill:
 * what it costs, what was paid, what is left, and who took each payment.
 *
 * Admin access may also take a wrong payment off the bill, after asking; it
 * goes to the Removed list and can be put back (request 29).
 *
 * Check out happens here too, with a warning when the room is not paid.
 *
 * Never: take a payment twice for one tap (the database refuses a repeat
 * within 3 minutes too); change a stay of a guest who has left.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { dayIn, formatPrice, nightWords } from '@amara/shared'
import { checkOut } from '@/lib/stays/data'
import { nudgeTvs } from '@/lib/stays/nudge'
import { METHODS, removePayment, setCheckout, type Payment } from '@/lib/stays/payments'
import type { Venue } from '@/lib/venues/data'
import { PaymentForm } from './PaymentForm'
import { dayWords, type GuestInHouse } from './useInHouse'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  guest: GuestInHouse
  // Admin access: may take a wrong payment off the bill.
  canEdit: boolean
  // Front desk or admin access: may extend, take payments and check out.
  // A supervisor without admin access only looks (BUILD A.1).
  canDesk?: boolean
  onChanged: () => void
  // The guest has left: the list says so and drops them.
  onCheckedOut: (name: string) => void
  onClose: () => void
}

// The day a number of nights after the day given (YYYY-MM-DD).
function plusNights(day: string, nights: number): string {
  const d = new Date(`${day}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + nights)
  return d.toISOString().slice(0, 10)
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
  const { stay, bill, nights } = guest
  const money = (minor: number | null) => formatPrice(minor ?? 0, venue.currency) || '0'
  const came = dayIn(new Date(stay.checked_in_at), venue.timezone)
  const [paying, setPaying] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Payment | null>(null)
  const [leaving, setLeaving] = useState(false)

  // Check out from here (request: one place for a guest's whole stay).
  async function leave() {
    setBusy(true)
    setProblem(null)
    const answer = await checkOut(db, stay.id)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    nudgeTvs(db, venue.id)
    onCheckedOut(stay.guest.name)
  }

  async function remove(p: Payment) {
    setBusy(true)
    setProblem(null)
    const answer = await removePayment(db, p.id)
    setBusy(false)
    setRemoving(null)
    if (answer.problem !== null) return setProblem(answer.problem)
    setSaved(
      `${money(p.amount_minor)} taken off the bill. It is under Removed if you need it back.`,
    )
    onChanged()
  }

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
    setSaved(`Due out ${dayWords(day)}.`)
    onChanged()
  }

  const methodWord = new Map(METHODS.map((m) => [m.key, m.label]))
  const cameAt = new Date(stay.checked_in_at).toLocaleString('en-GB', {
    timeZone: venue.timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })

  return (
    <div className={styles.backdrop} onClick={() => !busy && onClose()}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="guest-window-title" className={styles.panelTitle}>
          {stay.guest.name}
        </h2>
        <dl className={own.facts}>
          <div>
            <dt>Room</dt>
            <dd>
              {guest.room?.number ?? '?'}
              {guest.type ? `, ${guest.type.name}` : ''}
            </dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>
              {stay.guest.phone ? (
                <a href={`tel:${stay.guest.phone}`}>{stay.guest.phone}</a>
              ) : (
                'Not given'
              )}
            </dd>
          </div>
          <div>
            <dt>Checked in</dt>
            <dd>{cameAt}</dd>
          </div>
          <div>
            <dt>Due out</dt>
            <dd>{stay.expected_checkout ? dayWords(stay.expected_checkout) : 'Not set yet'}</dd>
          </div>
        </dl>

        {!paying && canDesk && (
          <>
            <span className={styles.label} id="due-out-pick">
              Extend or shorten the stay
            </span>
            <div className={styles.choices} role="group" aria-labelledby="due-out-pick">
              {[1, 2, 3, 7].map((n) => {
                const day = plusNights(came, n)
                const on = stay.expected_checkout === day
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={busy}
                    aria-pressed={on}
                    className={`${styles.choice} ${on ? styles.choiceOn : ''}`}
                    onClick={() => void changeCheckout(day)}
                  >
                    {n === 7 ? '1 week' : nightWords(n)}
                  </button>
                )
              })}
              <input
                type="date"
                aria-label="Another checkout day"
                className={`${styles.field} ${styles.floorField}`}
                min={plusNights(came, 1)}
                max={plusNights(came, 366)}
                value={stay.expected_checkout ?? ''}
                disabled={busy}
                onChange={(e) => void changeCheckout(e.target.value)}
              />
            </div>
          </>
        )}

        <h3 className={styles.subTitle}>The bill</h3>
        {guest.nightPriceMinor === null ? (
          <p className={styles.quiet}>
            No price a night yet. Someone with admin access sets it under Rooms, Room types and
            prices.
          </p>
        ) : (
          <dl className={own.bill}>
            <div>
              <dt>
                {nightWords(nights.nights)}
                {nights.soFar ? ' so far' : ''} at {money(guest.nightPriceMinor)}
                {guest.priceFromToday ? ' (today’s price)' : ''}
              </dt>
              <dd>{money(bill.roomMinor)}</dd>
            </div>
            <div>
              <dt>Paid for the room</dt>
              <dd>{money(bill.paidRoomMinor)}</dd>
            </div>
            <div className={own.total}>
              <dt>Still to pay</dt>
              <dd className={bill.owedMinor ? own.owes : own.paid}>
                {bill.owedMinor ? money(bill.owedMinor) : 'Paid in full'}
              </dd>
            </div>
          </dl>
        )}
        <dl className={own.bill}>
          {bill.paidExtrasMinor > 0 && (
            <div>
              <dt>Extras paid</dt>
              <dd>{money(bill.paidExtrasMinor)}</dd>
            </div>
          )}
          <div>
            <dt>Collected from this guest</dt>
            <dd>{money(bill.collectedMinor)}</dd>
          </div>
        </dl>

        {guest.payments.length > 0 && (
          <ul className={own.payments} aria-label="Payments">
            {guest.payments.map((p) => (
              <li key={p.id}>
                <span>
                  {new Date(p.taken_at).toLocaleString('en-GB', {
                    timeZone: venue.timezone,
                    day: 'numeric',
                    month: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                  {' · '}
                  {methodWord.get(p.method)}
                  {p.purpose === 'extra' ? ` · ${p.note ?? 'Extra'}` : ''}
                </span>
                <span className={own.amount}>
                  {money(p.amount_minor)}
                  {canEdit && (
                    <button
                      type="button"
                      className={own.remove}
                      disabled={busy}
                      aria-label={`Remove the payment of ${money(p.amount_minor)}`}
                      onClick={() => {
                        setSaved(null)
                        setPaying(false)
                        setLeaving(false)
                        setRemoving(p)
                      }}
                    >
                      Remove
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}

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

        {leaving ? (
          <div className={own.confirm} role="group" aria-label="Check out">
            <h3 className={styles.subTitle}>Check out {stay.guest.name}?</h3>
            {bill.owedMinor ? (
              <p className={`${styles.lead} ${own.warn}`}>
                {money(bill.owedMinor)} is still to pay for the room. Take the payment first, or
                check out anyway.
              </p>
            ) : null}
            <p className={styles.lead}>
              {guest.room?.number ?? 'The room'} becomes free and its TV goes back to the welcome
              screen.
            </p>
            <div className={styles.windowActions}>
              <button
                type="button"
                className={styles.link}
                disabled={busy}
                onClick={() => setLeaving(false)}
              >
                Keep them in
              </button>
              <button
                type="button"
                className={styles.primary}
                disabled={busy}
                onClick={() => void leave()}
              >
                {busy ? 'Checking out…' : 'Check out'}
              </button>
            </div>
          </div>
        ) : removing ? (
          <div className={own.confirm} role="group" aria-label="Remove a payment">
            <h3 className={styles.subTitle}>Take {money(removing.amount_minor)} off the bill?</h3>
            <p className={styles.lead}>
              It no longer counts as paid. It goes to Removed, where the owner, a manager or a
              supervisor can put it back.
            </p>
            <div className={styles.windowActions}>
              <button
                type="button"
                className={styles.link}
                disabled={busy}
                onClick={() => setRemoving(null)}
              >
                Keep it
              </button>
              <button
                type="button"
                className={styles.primary}
                disabled={busy}
                onClick={() => void remove(removing)}
              >
                {busy ? 'Removing…' : 'Remove payment'}
              </button>
            </div>
          </div>
        ) : paying ? (
          <PaymentForm
            db={db}
            stayId={stay.id}
            currency={venue.currency}
            suggestMinor={bill.owedMinor}
            onDone={(line) => {
              setPaying(false)
              setSaved(line)
              onChanged()
            }}
            onCancel={() => setPaying(false)}
          />
        ) : (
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
                  onClick={() => {
                    setSaved(null)
                    setLeaving(true)
                  }}
                >
                  Check out
                </button>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={busy}
                  onClick={() => {
                    setSaved(null)
                    setPaying(true)
                  }}
                >
                  Take a payment
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
