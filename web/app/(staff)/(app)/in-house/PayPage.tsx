// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/PayPage.tsx: Take a payment, from the front desk: the guest's
 * bill as it will print, the discount, then the payment.
 *
 * Why: Anthony, 2026-12-23: "that take payment page is where you get a
 * preview, the bill preview", printed so the guest can be handed their bill
 * before they pay; the discount is given here and nowhere else.
 *
 * Never: work a sum out here (shared/src/bill.ts does); offer the receipt
 * before a payment (it opens after one, GuestWindow.tsx).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Venue } from '@/lib/venues/data'
import { DiscountForm } from './DiscountForm'
import { PaymentForm } from './PaymentForm'
import { staySale } from './Receipt'
import { PrintCopy, Sheet } from './Sheet'
import type { GuestInHouse } from './useInHouse'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  guest: GuestInHouse
  // Loads the bill again after a discount, so the preview follows it.
  onChanged: () => Promise<void> | void
  onPaid: (line: string) => void
  onCancel: () => void
}

export function PayPage({ db, venue, guest, onChanged, onPaid, onCancel }: Props) {
  const { stay, bill } = guest
  const sale = staySale(guest)
  // A discount typed but not applied: the guest would pay too much.
  const [typing, setTyping] = useState(false)
  return (
    <>
      <div className={own.billSheet}>
        <Sheet venue={venue} sale={sale} scope="whole" />
      </div>
      <div className={own.printRow}>
        <button type="button" className={styles.link} onClick={() => window.print()}>
          Print the bill
        </button>
      </div>
      {bill.subtotalMinor > 0 && (
        <DiscountForm
          // A saved discount starts the boxes fresh.
          key={`${stay.discount_kind}-${stay.discount_value}`}
          db={db}
          stay={stay}
          subtotalMinor={bill.subtotalMinor}
          currency={venue.currency}
          onTyping={setTyping}
          onDone={() => {
            setTyping(false)
            return onChanged()
          }}
        />
      )}
      <PaymentForm
        // What is owed moved: the amount starts at it again.
        key={bill.owedMinor}
        db={db}
        stayId={stay.id}
        currency={venue.currency}
        suggestMinor={bill.owedMinor}
        waitFor={typing ? 'Please apply the discount first, or clear it.' : null}
        onDone={onPaid}
        onCancel={onCancel}
      />
      <PrintCopy venue={venue} sale={sale} scope="whole" />
    </>
  )
}
