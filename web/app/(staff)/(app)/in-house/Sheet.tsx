// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/Sheet.tsx: the sheet itself, as the guest gets it: the hotel, the
 * guest, everything by its full name with the amount, what was paid and what
 * is left. The receipt window, the check out window and a department's
 * receipt all draw this one. PrintCopy is what goes to the printer.
 *
 * Why: one sheet, so what is read on the screen is what is printed (split
 * from Receipt.tsx, 2026-12-22).
 *
 * Never: work a sum here (shared/src/receipt.ts does); put a phone number on
 * the sheet; print the app around the sheet.
 */
'use client'

import { createPortal } from 'react-dom'
import { formatPrice, receiptFor, type ReceiptInput } from '@amara/shared'
import { METHODS } from '@/lib/stays/payments'
import type { Venue } from '@/lib/venues/data'
import own from './receipt.module.css'

// What a sheet is about. from: the department, on its own receipts.
export type Sale = { guest: string; room: string; from?: string; input: ReceiptInput }

export function Sheet({ venue, sale, scope }: { venue: Venue; sale: Sale; scope: string }) {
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
  const r = receiptFor(sale.input, scope)
  // Before it is paid it is a bill; a receipt says what was paid.
  const title = r.owedMinor ? 'Bill' : 'Receipt'
  const place = [venue.address, venue.city].filter(Boolean).join(', ')
  return (
    <article className={own.sheet} aria-label={title}>
      <header className={own.head}>
        <span className={own.mark} aria-hidden="true">
          {venue.name.trim().charAt(0).toUpperCase()}
        </span>
        <h3 className={own.hotel}>{venue.name}</h3>
        {place && <p className={own.place}>{place}</p>}
        {sale.from && <p className={own.place}>{sale.from}</p>}
        <p className={own.kind}>{title}</p>
      </header>
      <dl className={own.who}>
        <div>
          <dt>Guest</dt>
          <dd>{sale.guest}</dd>
        </div>
        <div>
          <dt>Room</dt>
          <dd>{sale.room}</dd>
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
              <dt>{r.discount.note ? `Discount, ${r.discount.note}` : 'Discount'}</dt>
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
                <dt>{sale.from ? 'Paid' : 'Paid towards the bill'}</dt>
                <dd>{money(r.paidMinor)}</dd>
              </div>
            )}
          </dl>
        </>
      )}
      {r.owedMinor !== null && (
        <p className={own.balance}>
          {r.owedMinor > 0 ? (
            <>
              <span>Still to pay</span> <span>{money(r.owedMinor)}</span>
            </>
          ) : (
            'Paid in full. Thank you.'
          )}
        </p>
      )}
      <footer className={own.foot}>Powered by AmaraGuest</footer>
    </article>
  )
}

// The same sheet, straight on the page and out of sight, for the printer
// alone (app/globals.css, data-receipt-print).
export function PrintCopy(props: { venue: Venue; sale: Sale; scope: string }) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div data-receipt-print="">
      <Sheet {...props} />
    </div>,
    document.body,
  )
}
