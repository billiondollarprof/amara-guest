// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/Receipt.tsx: the guest's receipt: every thing they bought or used
 * by its full name with the amount, the discount, the total, what was paid
 * and what is left. The whole stay, only the room, one department's sales,
 * one thing, or one payment; picked from a drop down. Print sends the sheet to the
 * printer on its own, without the app around it.
 *
 * Why: Anthony, 2026-12-22 (BOOKINGS-AND-BILLS.md section 8): when they pay,
 * they get their receipt, with each item's name and amount. A receipt for one thing hides nothing: the full record
 * stays.
 *
 * Never: draw the sheet here (Sheet.tsx does); offer a receipt for nothing.
 */
'use client'

import { useState } from 'react'
import { formatPrice } from '@amara/shared'
import { AREAS } from '@/lib/stays/charges'
import type { Venue } from '@/lib/venues/data'
import { FloatingWindow, floatingStyles as floating } from '@/lib/ui/FloatingWindow'
import styles from '@/lib/ui/panels.module.css'
import { PrintCopy, Sheet, type Sale } from './Sheet'
import type { GuestInHouse } from './useInHouse'
import own from './receipt.module.css'

// What to say beside a discount: its percent, or nothing for an amount.
export const discountWords = (stay: GuestInHouse['stay']): string | null =>
  stay.discount_kind === 'percent' ? `${stay.discount_value}%` : null

// A guest's whole stay, as a sheet reads it.
export function staySale(guest: GuestInHouse): Sale {
  return {
    guest: guest.stay.guest.name,
    room: guest.room?.number ?? '',
    input: {
      nights: guest.nights.nights,
      nightPriceMinor: guest.nightPriceMinor,
      charges: guest.charges,
      payments: guest.payments,
      bill: guest.bill,
      discountNote: discountWords(guest.stay),
    },
  }
}

type Props = {
  venue: Venue
  sale: Sale
  // The one to show first: 'whole', or 'pay:<id>' straight after a payment.
  initial?: string
  // Straight after a payment: that it was recorded.
  said?: string
  onClose: () => void
}

export function ReceiptWindow({ venue, sale, initial = 'whole', said, onClose }: Props) {
  const [scope, setScope] = useState(initial)
  const { charges, payments, bill } = sale.input
  const money = (minor: number) => formatPrice(minor, venue.currency) || '0'
  const when = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', {
      timeZone: venue.timezone,
      day: 'numeric',
      month: 'short',
    })
  // Only what there is something for. A department has only itself.
  const parts: { value: string; label: string }[] = [
    { value: 'whole', label: sale.from ? 'Everything' : 'The whole stay' },
  ]
  if (!sale.from) {
    if (bill.roomMinor !== null) parts.push({ value: 'room', label: 'The room only' })
    for (const a of AREAS)
      if (charges.some((c) => c.area === a.key))
        parts.push({ value: `area:${a.key}`, label: `${a.label} only` })
  }

  return (
    <>
      <FloatingWindow title="Receipt" why={said} onClose={onClose}>
        <label className={`${styles.label} ${own.forLabel}`} htmlFor="receipt-for">
          Receipt for
        </label>
        <select
          id="receipt-for"
          className={styles.field}
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          {parts.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
          {charges.length > 0 && (
            <optgroup label="One thing">
              {charges.map((c) => (
                <option key={c.id} value={`charge:${c.id}`}>
                  {c.what}, {money(c.amount_minor)}
                </option>
              ))}
            </optgroup>
          )}
          {payments.length > 0 && (
            <optgroup label="One payment">
              {payments.map((p) => (
                <option key={p.id} value={`pay:${p.id}`}>
                  Payment of {money(p.amount_minor)}, {when(p.taken_at)}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        <div className={own.preview}>
          <Sheet venue={venue} sale={sale} scope={scope} />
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
      <PrintCopy venue={venue} sale={sale} scope={scope} />
    </>
  )
}
