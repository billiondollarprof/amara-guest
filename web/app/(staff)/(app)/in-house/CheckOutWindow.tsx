// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/CheckOutWindow.tsx: a guest is leaving. The whole bill, line by
 * line, with Print; then the one next step: take the payment while anything
 * is owed, or check them out, which asks for the PIN.
 *
 * Why: Anthony, 2026-12-21 (REVIEW B7), as Rhema's DischargeFlow.tsx: ask,
 * show the bill, pay, then the PIN. Rhema's steps are here in one window.
 *
 * Never: check anybody out from here without the PIN; offer to let a guest
 * leave owing to anyone without admin access (the database refuses it too).
 */
'use client'

import { formatPrice } from '@amara/shared'
import type { Venue } from '@/lib/venues/data'
import { FloatingWindow, floatingStyles as floating } from '@/lib/ui/FloatingWindow'
import styles from '@/lib/ui/panels.module.css'
import { staySale } from './Receipt'
import { PrintCopy, Sheet } from './Sheet'
import type { GuestInHouse } from './useInHouse'
import own from './receipt.module.css'

type Props = {
  venue: Venue
  guest: GuestInHouse
  // Admin access: may let them leave owing.
  canEdit: boolean
  onPay: () => void
  onCheckOut: () => void
  onLeaveOwing: () => void
  onCancel: () => void
}

export function CheckOutWindow({
  venue,
  guest,
  canEdit,
  onPay,
  onCheckOut,
  onLeaveOwing,
  onCancel,
}: Props) {
  const owes = guest.bill.owedMinor ?? 0
  const sale = staySale(guest)
  return (
    <>
      <FloatingWindow
        title={`Check out ${guest.stay.guest.name}?`}
        why={
          owes
            ? undefined
            : `${guest.room ? `Room ${guest.room.number}` : 'The room'} becomes free and its TV goes back to the welcome screen.`
        }
        warn={
          owes
            ? `${formatPrice(owes, venue.currency)} is still to pay. Take the payment first.`
            : null
        }
        onClose={onCancel}
      >
        <div className={own.preview}>
          <Sheet venue={venue} sale={sale} scope="whole" />
        </div>
        <div className={own.quietActions}>
          <button type="button" className={styles.link} onClick={() => window.print()}>
            Print
          </button>
          {owes > 0 && canEdit && (
            <button type="button" className={styles.link} onClick={onLeaveOwing}>
              Let them leave owing
            </button>
          )}
        </div>
        <div className={floating.buttons}>
          <button type="button" className={floating.button} onClick={onCancel}>
            Cancel
          </button>
          {owes > 0 ? (
            <button type="button" className={floating.go} onClick={onPay}>
              Take payment
            </button>
          ) : (
            <button type="button" className={floating.go} onClick={onCheckOut}>
              Check out
            </button>
          )}
        </div>
      </FloatingWindow>
      <PrintCopy venue={venue} sale={sale} scope="whole" />
    </>
  )
}
