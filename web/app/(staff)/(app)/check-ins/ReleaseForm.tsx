// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * ReleaseForm.tsx: let a booked room go, inside the booking's window
 * (BOOKINGS-AND-BILLS.md section 4). Why (they changed their mind, or the
 * booking expired), then the refund (none, all, or part, and how it was
 * given back), then the person's PIN.
 *
 * Why: Anthony, 2026-12-16: "release (changed mind or expired) with a
 * refund option and the PIN, by front desk or admin access." A booking
 * with money on it is let go here, never by Cancel, so the refund is
 * always decided and recorded.
 *
 * Never: offer to refund more than was paid (the database refuses it too);
 * offer Expired before the nights have passed.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice, priceForEditing } from '@amara/shared'
import { releaseBooking, type ReleaseReason } from '@/lib/bookings/money'
import type { Booking } from '@/lib/bookings/data'
import { PinWindow } from '@/lib/ui/PinWindow'
import { PayFields, readPay, type Pay } from './PayFields'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  db: SupabaseClient
  booking: Booking
  roomNumber: string
  currency: string
  // What is paid on the booking now, in kobo.
  paid: number
  expired: boolean
  onDone: (line: string) => void
  onCancel: () => void
}

type Refund = 'none' | 'all' | 'part'

export function ReleaseForm(props: Props) {
  const { db, booking, roomNumber, currency, paid, expired, onCancel } = props
  const [reason, setReason] = useState<ReleaseReason>(expired ? 'expired' : 'changed_mind')
  const [refund, setRefund] = useState<Refund>('none')
  const [pay, setPay] = useState<Pay>({ amount: '', method: null })
  const [problem, setProblem] = useState<string | null>(null)
  const [ready, setReady] = useState<{ minor: number; method: Pay['method'] } | null>(null)

  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`

  // ===== 1. Check the answers, then ask for the PIN ===========================
  function next(event: React.FormEvent) {
    event.preventDefault()
    if (refund === 'none' || paid <= 0) return setReady({ minor: 0, method: null })
    const read = readPay(refund === 'all' ? { ...pay, amount: priceForEditing(paid) } : pay)
    if (typeof read === 'string')
      return setProblem(read.replace('how much was paid', 'how much is given back'))
    if (read.minor > paid)
      return setProblem(`The refund cannot be more than was paid: ${formatPrice(paid, currency)}.`)
    setProblem(null)
    setReady(read)
  }

  const refundWords =
    ready && ready.minor > 0 ? `${formatPrice(ready.minor, currency)} is given back. ` : ''

  return (
    <form onSubmit={next} noValidate aria-label="Release the room">
      <h3 className={styles.subTitle}>Release the room</h3>
      <span className={styles.label} id="release-why">
        Why
      </span>
      <div className={styles.choices} role="group" aria-labelledby="release-why">
        <button
          type="button"
          aria-pressed={reason === 'changed_mind'}
          className={chip(reason === 'changed_mind')}
          onClick={() => setReason('changed_mind')}
        >
          Changed their mind
        </button>
        {expired && (
          <button
            type="button"
            aria-pressed={reason === 'expired'}
            className={chip(reason === 'expired')}
            onClick={() => setReason('expired')}
          >
            Expired
          </button>
        )}
      </div>
      {paid > 0 && (
        <>
          <span className={styles.label} id="release-refund">
            Refund ({formatPrice(paid, currency)} was paid)
          </span>
          <div className={styles.choices} role="group" aria-labelledby="release-refund">
            {(
              [
                ['none', 'No refund'],
                ['all', 'All of it'],
                ['part', 'Part of it'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={refund === key}
                className={chip(refund === key)}
                onClick={() => {
                  setProblem(null)
                  setRefund(key)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {refund === 'part' && (
            <PayFields
              idPrefix="release-"
              currency={currency}
              pay={pay}
              amountLabel="Refund"
              howLabel="Given back by"
              onChange={(p) => {
                setProblem(null)
                setPay(p)
              }}
            />
          )}
          {refund === 'all' && (
            <PayFields
              idPrefix="release-"
              currency={currency}
              pay={{ ...pay, amount: priceForEditing(paid) }}
              amountLabel="Refund"
              howLabel="Given back by"
              fixed
              onChange={(p) => setPay({ ...p, amount: '' })}
            />
          )}
        </>
      )}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.windowActions}>
        <button type="button" className={styles.link} onClick={onCancel}>
          Back
        </button>
        <button type="submit" className={styles.primary}>
          Release
        </button>
      </div>
      {ready && (
        <PinWindow
          title={`Release ${roomNumber} from ${booking.guest_name}’s booking?`}
          why={`${refundWords}The room becomes free, and the booking is kept on record as ${reason === 'expired' ? 'expired' : 'released'}.`}
          action="Release the room"
          doing="Releasing…"
          danger
          run={async (pin) =>
            (await releaseBooking(db, booking.id, reason, ready.minor, ready.method, pin)).problem
          }
          onDone={() =>
            props.onDone(
              ready.minor > 0
                ? `${roomNumber} is released. ${formatPrice(ready.minor, currency)} was given back to ${booking.guest_name}.`
                : `${roomNumber} is released from ${booking.guest_name}’s booking.`,
            )
          }
          onCancel={() => setReady(null)}
        />
      )}
    </form>
  )
}
