// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/Receipt.tsx: the guest's receipt: every thing they bought or used
 * by its full name with the amount, the discount, the total, what was paid
 * and what is left. The whole stay, only the room, one department's sales,
 * or one payment; picked from a drop down. Print sends the sheet to the
 * printer on its own, without the app around it.
 *
 * Why: Anthony, 2026-12-22 (BOOKINGS-AND-BILLS.md section 8): when they pay,
 * they get their receipt, with each item's name and amount, and a place for a
 * discount coupon. A receipt for one thing hides nothing: the full record
 * stays.
 *
 * Never: work a sum here (shared/src/receipt.ts does); put a phone number on
 * the sheet; print the app around the sheet.
 */
'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { formatPrice, receiptFor } from '@amara/shared'
import { AREAS } from '@/lib/stays/charges'
import { METHODS } from '@/lib/stays/payments'
import type { Venue } from '@/lib/venues/data'
import { FloatingWindow, floatingStyles as floating } from '@/lib/ui/FloatingWindow'
import styles from '@/lib/ui/panels.module.css'
import type { GuestInHouse } from './useInHouse'
import own from './receipt.module.css'

type Props = {
  venue: Venue
  guest: GuestInHouse
  // The one to show first: 'whole', or 'pay:<id>' straight after a payment.
  initial?: string
  onClose: () => void
}

function Sheet({ venue, guest, scope }: { venue: Venue; guest: GuestInHouse; scope: string }) {
  const money = (minor: number) => formatPrice(minor, venue.currency) || '0'
  const methodWord = new Map(METHODS.map((m) => [m.key, m.label]))
  const at = (iso: string) =>
    new Date(iso).toLocaleString('en-GB', {
      timeZone: venue.timezone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  const r = receiptFor(
    {
      nights: guest.nights.nights,
      nightPriceMinor: guest.nightPriceMinor,
      charges: guest.charges,
      payments: guest.payments,
      bill: guest.bill,
      discountNote: guest.stay.discount_note,
    },
    scope,
  )
  const place = [venue.address, venue.city].filter(Boolean).join(', ')
  return (
    <article className={own.sheet} aria-label="Receipt">
      <header className={own.head}>
        <span className={own.mark} aria-hidden="true">
          {venue.name.trim().charAt(0).toUpperCase()}
        </span>
        <h3 className={own.hotel}>{venue.name}</h3>
        {place && <p className={own.place}>{place}</p>}
        <p className={own.kind}>Receipt</p>
      </header>
      <dl className={own.who}>
        <div>
          <dt>Guest</dt>
          <dd>{guest.stay.guest.name}</dd>
        </div>
        <div>
          <dt>Room</dt>
          <dd>{guest.room?.number ?? ''}</dd>
        </div>
        <div>
          <dt>Date</dt>
          <dd>{at(new Date().toISOString())}</dd>
        </div>
      </dl>
      {r.lines.length > 0 && (
        <dl className={own.lines}>
          {r.lines.map((l, i) => (
            <div key={`${l.what}-${i}`}>
              <dt>{l.what}</dt>
              <dd>{money(l.amountMinor)}</dd>
            </div>
          ))}
          {r.discount && (
            <div>
              <dt>Discount: {r.discount.note}</dt>
              <dd>{`− ${money(r.discount.amountMinor)}`}</dd>
            </div>
          )}
          {r.totalMinor !== null && (
            <div className={own.total}>
              <dt>Total</dt>
              <dd>{money(r.totalMinor)}</dd>
            </div>
          )}
        </dl>
      )}
      {r.payments.length > 0 && (
        <>
          <p className={own.sub}>{r.payments.length === 1 ? 'Payment' : 'Payments'}</p>
          <dl className={own.lines}>
            {r.payments.map((p) => (
              <div key={p.id}>
                <dt>
                  {at(p.taken_at)}, {methodWord.get(p.method as never) ?? p.method}
                  {p.purpose === 'extra' ? `, ${p.note ?? 'paid on the spot'}` : ''}
                </dt>
                <dd>{money(p.amount_minor)}</dd>
              </div>
            ))}
            {scope === 'whole' && (
              <div className={own.total}>
                <dt>Paid towards the bill</dt>
                <dd>{money(r.paidMinor)}</dd>
              </div>
            )}
          </dl>
        </>
      )}
      {r.owedMinor !== null && (
        <p className={own.balance}>
          {r.owedMinor > 0 ? `Still to pay: ${money(r.owedMinor)}` : 'Paid in full. Thank you.'}
        </p>
      )}
      <footer className={own.foot}>Powered by AmaraGuest</footer>
    </article>
  )
}

export function ReceiptWindow({ venue, guest, initial = 'whole', onClose }: Props) {
  const [scope, setScope] = useState(initial)
  const money = (minor: number) => formatPrice(minor, venue.currency) || '0'
  const when = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', {
      timeZone: venue.timezone,
      day: 'numeric',
      month: 'short',
    })
  // Only what there is something for.
  const options: { value: string; label: string }[] = [{ value: 'whole', label: 'The whole stay' }]
  if (guest.bill.roomMinor !== null) options.push({ value: 'room', label: 'The room only' })
  for (const a of AREAS)
    if (guest.charges.some((c) => c.area === a.key))
      options.push({ value: `area:${a.key}`, label: `${a.label} only` })
  for (const p of guest.payments)
    options.push({
      value: `pay:${p.id}`,
      label: `Payment of ${money(p.amount_minor)}, ${when(p.taken_at)}`,
    })

  return (
    <>
      <FloatingWindow title="Receipt" onClose={onClose}>
        <label className={`${styles.label} ${own.forLabel}`} htmlFor="receipt-for">
          Receipt for
        </label>
        <select
          id="receipt-for"
          className={`${styles.field} ${styles.pickSelect}`}
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <div className={own.preview}>
          <Sheet venue={venue} guest={guest} scope={scope} />
        </div>
        <div className={floating.buttons}>
          <button type="button" className={floating.button} onClick={onClose}>
            Close
          </button>
          <button type="button" className={floating.go} onClick={() => window.print()}>
            Print
          </button>
        </div>
      </FloatingWindow>
      {typeof document !== 'undefined' &&
        createPortal(
          <div data-receipt-print="">
            <Sheet venue={venue} guest={guest} scope={scope} />
          </div>,
          document.body,
        )}
    </>
  )
}
