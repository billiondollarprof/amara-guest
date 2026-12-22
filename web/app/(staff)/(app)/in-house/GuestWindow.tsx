// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/GuestWindow.tsx: one guest's stay in a floating window: their
 * phone, when they came, when they are due out (and changing it), the bill
 * (BillLines), putting something they took on it, and taking a payment.
 *
 * Why: Anthony, 2026-12-14 (request 31), as Rhema shows a patient's bill:
 * what it costs, what was paid, what is left, and who took each payment.
 *
 * Admin access may also take a wrong payment or charge off the bill, with
 * the PIN; it goes to the Removed list and can be put back (request 29).
 *
 * Check out happens here too, and waits until the bill is paid. Only admin
 * access lets a guest leave owing, with the PIN, and it is logged
 * (HOTEL-OPS.md item 2; the database refuses anyone else).
 *
 * Never: take a payment twice for one tap (the database refuses a repeat
 * within 3 minutes too); change a stay of a guest who has left.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { dayIn, formatPrice, nightWords } from '@amara/shared'
import { checkOutOwing, removeCharge, type Charge } from '@/lib/stays/charges'
import { checkOut } from '@/lib/stays/data'
import { nudgeTvs } from '@/lib/stays/nudge'
import { removePayment, setCheckout, type Payment } from '@/lib/stays/payments'
import type { Venue } from '@/lib/venues/data'
import { PinWindow } from '@/lib/ui/PinWindow'
import { BillLines } from './BillLines'
import { ChargeForm } from './ChargeForm'
import { DiscountForm } from './DiscountForm'
import { ReceiptWindow } from './Receipt'
import { PaymentForm } from './PaymentForm'
import { clearDiscount } from '@/lib/stays/discount'
import { StayRequests } from './StayRequests'
import { dayWords, type GuestInHouse } from './useInHouse'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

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
  const { stay, bill } = guest
  const money = (minor: number | null) => formatPrice(minor ?? 0, venue.currency) || '0'
  const came = dayIn(new Date(stay.checked_in_at), venue.timezone)
  // What is still to pay (0 when there is nothing to go by), as the
  // database counts it before check out.
  const owes = bill.owedMinor ?? 0
  const [paying, setPaying] = useState(false)
  const [adding, setAdding] = useState(false)
  const [discounting, setDiscounting] = useState(false)
  const [unDiscount, setUnDiscount] = useState(false)
  // The receipt window: 'whole', or 'pay:<id>'; and the offer after a payment.
  const [receipt, setReceipt] = useState<string | null>(null)
  const [offerReceipt, setOfferReceipt] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Payment | null>(null)
  const [unloading, setUnloading] = useState<Charge | null>(null)
  const [leaving, setLeaving] = useState(false)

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
          <div className={own.phoneFact}>
            <dt>Phone</dt>
            <dd className={own.phone}>
              {stay.guest.phone ? (
                <a href={`tel:${stay.guest.phone}`}>{stay.guest.phone}</a>
              ) : (
                'Not given'
              )}
            </dd>
          </div>
          <div className={own.cameFact}>
            <dt>Checked in</dt>
            <dd>{cameAt}</dd>
          </div>
          <div>
            <dt>Due out</dt>
            <dd>{stay.expected_checkout ? dayWords(stay.expected_checkout) : 'Not set yet'}</dd>
          </div>
        </dl>

        {!paying && !adding && !discounting && canDesk && (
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

        <BillLines
          venue={venue}
          guest={guest}
          canEdit={canEdit}
          canDesk={canDesk}
          busy={busy}
          onRemoveDiscount={() => {
            setSaved(null)
            setPaying(false)
            setLeaving(false)
            setUnDiscount(true)
          }}
          onRemoveCharge={(c) => {
            setSaved(null)
            setPaying(false)
            setLeaving(false)
            setUnloading(c)
          }}
          onRemovePayment={(p) => {
            setSaved(null)
            setPaying(false)
            setLeaving(false)
            setRemoving(p)
          }}
        />
        <StayRequests db={db} stayId={stay.id} timezone={venue.timezone} />
        {canDesk && !paying && !adding && !discounting && (
          <div className={own.lineActions}>
            <button
              type="button"
              className={own.addLine}
              disabled={busy}
              onClick={() => {
                setSaved(null)
                setProblem(null)
                setAdding(true)
              }}
            >
              Add to the bill
            </button>
            <button
              type="button"
              className={own.addLine}
              disabled={busy}
              onClick={() => {
                setSaved(null)
                setProblem(null)
                setDiscounting(true)
              }}
            >
              {guest.bill.discountMinor > 0 ? 'Change the discount' : 'Give a discount'}
            </button>
            <button
              type="button"
              className={own.addLine}
              disabled={busy}
              onClick={() => setReceipt('whole')}
            >
              Receipt
            </button>
          </div>
        )}

        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
        {saved && (
          <p className={styles.saved} role="status">
            {saved}
            {offerReceipt && (
              <>
                {' '}
                <button type="button" className={styles.link} onClick={() => setReceipt('whole')}>
                  Receipt
                </button>
              </>
            )}
          </p>
        )}

        {adding ? (
          <ChargeForm
            db={db}
            stayId={stay.id}
            guestName={stay.guest.name}
            currency={venue.currency}
            onDone={(line) => {
              setAdding(false)
              setOfferReceipt(false)
              setSaved(line)
              onChanged()
            }}
            onCancel={() => setAdding(false)}
          />
        ) : discounting ? (
          <DiscountForm
            db={db}
            stayId={stay.id}
            guestName={stay.guest.name}
            currency={venue.currency}
            onDone={(line) => {
              setDiscounting(false)
              setOfferReceipt(false)
              setSaved(line)
              onChanged()
            }}
            onCancel={() => setDiscounting(false)}
          />
        ) : paying ? (
          <PaymentForm
            db={db}
            stayId={stay.id}
            currency={venue.currency}
            suggestMinor={bill.owedMinor}
            onDone={(line) => {
              setPaying(false)
              setOfferReceipt(true)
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
                    setProblem(null)
                    // Not paid: only admin access may let them leave owing.
                    if (owes && !canEdit)
                      return setProblem(
                        `${money(owes)} is still to pay. Take the payment first. Only someone with admin access can let a guest leave owing.`,
                      )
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
        {receipt && (
          <ReceiptWindow
            venue={venue}
            guest={guest}
            initial={receipt}
            onClose={() => setReceipt(null)}
          />
        )}
        {unDiscount && (
          <PinWindow
            title="Take the discount off the bill?"
            why={`${guest.stay.discount_note ?? 'The coupon'} no longer counts. What is owed goes back up.`}
            action="Take it off"
            doing="Removing…"
            danger
            run={async (pin) => (await clearDiscount(db, stay.id, pin)).problem}
            onDone={() => {
              setUnDiscount(false)
              setOfferReceipt(false)
              setSaved('The discount is off the bill.')
              onChanged()
            }}
            onCancel={() => setUnDiscount(false)}
          />
        )}
        {leaving && owes > 0 && (
          <PinWindow
            title={`Let ${stay.guest.name} leave owing ${money(owes)}?`}
            why="They check out without paying. What they owe stays on their record, in your name, and it is logged."
            action="Let them leave owing"
            doing="Checking out…"
            danger
            run={async (pin) => (await checkOutOwing(db, stay.id, pin)).problem}
            onDone={() => {
              setLeaving(false)
              nudgeTvs(db, venue.id)
              onCheckedOut(stay.guest.name)
            }}
            onCancel={() => setLeaving(false)}
          />
        )}
        {leaving && owes === 0 && (
          <PinWindow
            title={`Check out ${stay.guest.name}?`}
            why={`${guest.room?.number ?? 'The room'} becomes free and its TV goes back to the welcome screen.`}
            action="Check out"
            doing="Checking out…"
            run={async (pin) => (await checkOut(db, stay.id, pin)).problem}
            onDone={() => {
              setLeaving(false)
              nudgeTvs(db, venue.id)
              onCheckedOut(stay.guest.name)
            }}
            onCancel={() => setLeaving(false)}
          />
        )}
        {removing && (
          <PinWindow
            title={`Take ${money(removing.amount_minor)} off the bill?`}
            why="It no longer counts as paid. It goes to Removed, where someone with admin access can put it back."
            action="Remove payment"
            doing="Removing…"
            danger
            run={async (pin) => (await removePayment(db, removing.id, pin)).problem}
            onDone={() => {
              setSaved(
                `${money(removing.amount_minor)} taken off the bill. It is under Removed if you need it back.`,
              )
              setRemoving(null)
              onChanged()
            }}
            onCancel={() => setRemoving(null)}
          />
        )}
        {unloading && (
          <PinWindow
            title={`Take ${unloading.what} off the bill?`}
            why={`${money(unloading.amount_minor)} no longer counts on the bill. It goes to Removed, where someone with admin access can put it back.`}
            action="Remove it"
            doing="Removing…"
            danger
            run={async (pin) => (await removeCharge(db, unloading.id, pin)).problem}
            onDone={() => {
              setSaved(
                `${unloading.what} taken off the bill. It is under Removed if you need it back.`,
              )
              setUnloading(null)
              onChanged()
            }}
            onCancel={() => setUnloading(null)}
          />
        )}
      </div>
    </div>
  )
}
