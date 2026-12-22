// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/GuestAsks.tsx: everything a guest's window asks in the middle of
 * the screen: the receipt, check out, and the actions that need the PIN
 * (check out, leave owing, take a payment, a charge or the discount off).
 *
 * Why: split from GuestWindow.tsx (2026-12-22), so each file does one job.
 *
 * Never: act without the PIN; show two of these at once.
 */
'use client'

import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '@amara/shared'
import { checkOutOwing, removeCharge, type Charge } from '@/lib/stays/charges'
import { checkOut } from '@/lib/stays/data'
import { clearDiscount } from '@/lib/stays/discount'
import { nudgeTvs } from '@/lib/stays/nudge'
import { removePayment, type Payment } from '@/lib/stays/payments'
import { PinWindow } from '@/lib/ui/PinWindow'
import type { Venue } from '@/lib/venues/data'
import { CheckOutWindow } from './CheckOutWindow'
import { ReceiptWindow, staySale } from './Receipt'
import type { GuestInHouse } from './useInHouse'

export type Ask =
  | { kind: 'receipt' }
  // Check out: the bill first, then the PIN; or leaving without paying.
  | { kind: 'leave' }
  | { kind: 'leave-pin' }
  | { kind: 'leave-owing' }
  | { kind: 'discount' }
  | { kind: 'charge'; charge: Charge }
  | { kind: 'payment'; payment: Payment }

type Props = {
  db: SupabaseClient
  venue: Venue
  guest: GuestInHouse
  canEdit: boolean
  ask: Ask
  onAsk: (next: Ask | null) => void
  onPay: () => void
  // Something was taken off the bill: the line to say.
  onSaved: (line: string) => void
  onCheckedOut: (name: string) => void
}

export function GuestAsks({
  db,
  venue,
  guest,
  canEdit,
  ask,
  onAsk,
  onPay,
  onSaved,
  onCheckedOut,
}: Props) {
  const { stay, bill } = guest
  const money = (minor: number | null) => formatPrice(minor ?? 0, venue.currency) || '0'
  const close = () => onAsk(null)
  const left = () => {
    nudgeTvs(db, venue.id)
    onCheckedOut(stay.guest.name)
  }

  switch (ask.kind) {
    case 'receipt':
      return <ReceiptWindow venue={venue} sale={staySale(guest)} onClose={close} />
    case 'leave':
      return (
        <CheckOutWindow
          venue={venue}
          guest={guest}
          canEdit={canEdit}
          onPay={onPay}
          onCheckOut={() => onAsk({ kind: 'leave-pin' })}
          onLeaveOwing={() => onAsk({ kind: 'leave-owing' })}
          onCancel={close}
        />
      )
    case 'leave-pin':
      return (
        <PinWindow
          title={`Check out ${stay.guest.name}`}
          why="The bill is paid. This ends their stay."
          action="Check out"
          doing="Checking out…"
          run={async (pin) => (await checkOut(db, stay.id, pin)).problem}
          onDone={left}
          onCancel={close}
        />
      )
    case 'leave-owing':
      return (
        <PinWindow
          title={`Let ${stay.guest.name} leave owing ${money(bill.owedMinor)}?`}
          why="They check out without paying. What they owe stays on their record, in your name, and it is logged."
          action="Let them leave owing"
          doing="Checking out…"
          danger
          run={async (pin) => (await checkOutOwing(db, stay.id, pin)).problem}
          onDone={left}
          onCancel={close}
        />
      )
    case 'discount':
      return (
        <PinWindow
          title="Take the discount off the bill?"
          why={`${stay.discount_note ?? 'The coupon'} no longer counts. What is owed goes back up.`}
          action="Take it off"
          doing="Removing…"
          danger
          run={async (pin) => (await clearDiscount(db, stay.id, pin)).problem}
          onDone={() => onSaved('The discount is off the bill.')}
          onCancel={close}
        />
      )
    case 'payment':
      return (
        <PinWindow
          title={`Take ${money(ask.payment.amount_minor)} off the bill?`}
          why="It no longer counts as paid. It goes to Removed, where someone with admin access can put it back."
          action="Remove payment"
          doing="Removing…"
          danger
          run={async (pin) => (await removePayment(db, ask.payment.id, pin)).problem}
          onDone={() =>
            onSaved(
              `${money(ask.payment.amount_minor)} taken off the bill. It is under Removed if you need it back.`,
            )
          }
          onCancel={close}
        />
      )
    case 'charge':
      return (
        <PinWindow
          title={`Take ${ask.charge.what} off the bill?`}
          why={`${money(ask.charge.amount_minor)} no longer counts on the bill. It goes to Removed, where someone with admin access can put it back.`}
          action="Remove it"
          doing="Removing…"
          danger
          run={async (pin) => (await removeCharge(db, ask.charge.id, pin)).problem}
          onDone={() =>
            onSaved(
              `${ask.charge.what} taken off the bill. It is under Removed if you need it back.`,
            )
          }
          onCancel={close}
        />
      )
  }
}
