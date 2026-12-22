// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/BillLines.tsx: one guest's bill, line by line: the nights,
 * everything they took, what was paid, what is still to pay, and the
 * payments taken, each with who could take it off.
 *
 * Why: Anthony, 2026-12-16 (HOTEL-OPS.md item 2), as Rhema shows an
 * inpatient's bill: every line, what was paid, what is left.
 *
 * Never: work money out here. The sums come from shared/src/bill.ts.
 */
'use client'

import { formatPrice, nightWords } from '@amara/shared'
import { AREAS, type Charge } from '@/lib/stays/charges'
import { METHODS, type Payment } from '@/lib/stays/payments'
import type { Venue } from '@/lib/venues/data'
import type { GuestInHouse } from './useInHouse'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'
import { Cut } from '@/lib/ui/Cut'

type Props = {
  venue: Venue
  guest: GuestInHouse
  // Admin access: may take a charge or a payment off, with the PIN.
  canEdit: boolean
  busy: boolean
  onRemoveCharge: (c: Charge) => void
  onRemovePayment: (p: Payment) => void
  // Front desk or admin access: may take the coupon off (with the PIN).
  canDesk?: boolean
  onRemoveDiscount?: () => void
}

export function BillLines({
  venue,
  guest,
  canEdit,
  busy,
  onRemoveCharge,
  onRemovePayment,
  canDesk = false,
  onRemoveDiscount,
}: Props) {
  const { bill, nights } = guest
  const money = (minor: number | null) => formatPrice(minor ?? 0, venue.currency) || '0'
  const areaWord = new Map(AREAS.map((a) => [a.key, a.label]))
  const methodWord = new Map(METHODS.map((m) => [m.key, m.label]))
  const at = (iso: string) =>
    new Date(iso).toLocaleString('en-GB', {
      timeZone: venue.timezone,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })

  return (
    <>
      <h3 className={styles.subTitle}>The bill</h3>
      {guest.nightPriceMinor === null && (
        <p className={styles.quiet}>
          No price a night yet. Someone with admin access sets it under Rooms, Room types and
          prices.
        </p>
      )}
      <dl className={own.bill}>
        {guest.nightPriceMinor !== null && (
          <div>
            <dt>
              <Cut className={own.one}>
                {nightWords(nights.nights)}
                {nights.soFar ? ' so far' : ''}
              </Cut>
              {/* The price a night on its own line: an amount is never cut. */}
              <span className={own.from}>
                {money(guest.nightPriceMinor)} a night
                {guest.priceFromToday ? ', today’s price' : ''}
              </span>
            </dt>
            <dd>{money(bill.roomMinor)}</dd>
          </div>
        )}
        {guest.charges.map((c) => (
          <div key={c.id}>
            <dt>
              <Cut className={own.one}>{c.what}</Cut>
              <Cut className={`${own.one} ${own.from}`}>
                {areaWord.get(c.area)}, {at(c.added_at)}
              </Cut>
            </dt>
            <dd className={own.amount}>
              {money(c.amount_minor)}
              {canEdit && (
                <button
                  type="button"
                  className={own.remove}
                  disabled={busy}
                  aria-label={`Take ${c.what} off the bill`}
                  onClick={() => onRemoveCharge(c)}
                >
                  Remove
                </button>
              )}
            </dd>
          </div>
        ))}
        {bill.discountMinor > 0 && (
          <div>
            <dt>
              <Cut className={own.one}>Discount</Cut>
              <Cut className={`${own.one} ${own.from}`}>{guest.stay.discount_note}</Cut>
            </dt>
            <dd className={own.amount}>
              {`− ${money(bill.discountMinor)}`}
              {canDesk && onRemoveDiscount && (
                <button
                  type="button"
                  className={own.remove}
                  disabled={busy}
                  aria-label="Take the discount off the bill"
                  onClick={onRemoveDiscount}
                >
                  Remove
                </button>
              )}
            </dd>
          </div>
        )}
        {bill.owedMinor !== null && (
          <>
            <div>
              <dt>Paid</dt>
              <dd>{bill.paidRoomMinor ? `− ${money(bill.paidRoomMinor)}` : money(0)}</dd>
            </div>
            <div className={own.total}>
              <dt>Still to pay</dt>
              <dd className={bill.owedMinor ? own.owes : own.paid}>
                {bill.owedMinor ? money(bill.owedMinor) : 'Paid in full'}
              </dd>
            </div>
          </>
        )}
      </dl>
      <dl className={own.bill}>
        {bill.paidExtrasMinor > 0 && (
          <div>
            <dt>Extras paid on the spot</dt>
            <dd>{money(bill.paidExtrasMinor)}</dd>
          </div>
        )}
        {/* Said only when it is not the Paid line again. */}
        {(bill.paidExtrasMinor > 0 || bill.owedMinor === null) && (
          <div>
            <dt>Collected so far</dt>
            <dd>{money(bill.collectedMinor)}</dd>
          </div>
        )}
      </dl>

      {guest.payments.length > 0 && (
        <ul className={own.payments} aria-label="Payments">
          {guest.payments.map((p) => (
            <li key={p.id}>
              <Cut className={own.one}>
                {at(p.taken_at)}
                {' · '}
                {methodWord.get(p.method)}
                {p.purpose === 'extra' ? ` · ${p.note ?? 'Extra'}` : ''}
                {p.area ? ` · ${areaWord.get(p.area)}` : ''}
              </Cut>
              <span className={own.amount}>
                {money(p.amount_minor)}
                {canEdit && (
                  <button
                    type="button"
                    className={own.remove}
                    disabled={busy}
                    aria-label={`Remove the payment of ${money(p.amount_minor)}`}
                    onClick={() => onRemovePayment(p)}
                  >
                    Remove
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
