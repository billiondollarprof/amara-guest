// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/DepartmentWindow.tsx: one guest, as the kitchen or the bar sees
 * them: what this department sold them, what was paid for it, what is left;
 * take an order from its own menu; take the payment where the hotel allows
 * it (if not, the front desk collects); and its own receipt.
 *
 * Why: Anthony, 2026-12-21 (REVIEW B6, B8, B9; BOOKINGS-AND-BILLS.md
 * sections 5, 6 and 8).
 *
 * Never: show the room, the discount, the whole bill or another
 * department's sales; offer a payment the hotel has not allowed.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { departmentReceipt, formatPrice } from '@amara/shared'
import type { Job } from '@/lib/menu/departments'
import { departmentBill, type DepartmentBill, type DepartmentGuest } from '@/lib/orders/data'
import { PhoneOrder } from '@/lib/orders/PhoneOrder'
import { useWaiting } from '@/lib/requests/waiting'
import { METHODS } from '@/lib/stays/payments'
import { Cut } from '@/lib/ui/Cut'
import type { Venue } from '@/lib/venues/data'
import { PaymentForm } from './PaymentForm'
import { ReceiptWindow } from './Receipt'
import { StayRequests } from './StayRequests'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  job: Job
  // The hotel's own name for the department.
  name: string
  guest: DepartmentGuest
  onChanged: () => void
  onClose: () => void
}

export function DepartmentWindow({ db, venue, job, name, guest, onChanged, onClose }: Props) {
  const [bill, setBill] = useState<DepartmentBill | null>(null)
  const [show, setShow] = useState<'order' | 'pay' | 'receipt' | null>(null)
  const [saved, setSaved] = useState<{ line: string; paid: boolean } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [ordered, setOrdered] = useState(0)
  const waiting = useWaiting()
  const money = (minor: number) => formatPrice(minor, venue.currency) || '0'
  const at = (iso: string) =>
    new Date(iso).toLocaleString('en-GB', {
      timeZone: venue.timezone,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    })
  const methodWord = new Map(METHODS.map((m) => [m.key, m.label]))

  // ===== 1. This department's lines ========================================
  const load = useCallback(async () => {
    const answer = await departmentBill(db, guest.stay_id, job)
    setProblem(answer.problem)
    if (answer.problem === null) setBill(answer.data)
  }, [db, guest.stay_id, job])
  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  // ===== 2. The window =====================================================
  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.window}
        role="dialog"
        aria-modal="true"
        aria-labelledby="department-window-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="department-window-title" className={`${styles.panelTitle} ${own.tightTitle}`}>
          {guest.guest}
        </h2>
        <p className={own.under}>Room {guest.room}</p>

        <h3 className={styles.subTitle}>From the {name}</h3>
        {!bill && !problem && <p className={styles.quiet}>Loading…</p>}
        {bill && bill.charges.length === 0 && (
          <p className={styles.quiet}>Nothing yet. What you serve shows here.</p>
        )}
        {bill && bill.charges.length > 0 && (
          <dl className={own.bill}>
            {bill.charges.map((c) => (
              <div key={c.id}>
                <dt>
                  <Cut className={own.one}>{c.what}</Cut>
                  <span className={own.from}>{at(c.added_at)}</span>
                </dt>
                <dd>{money(c.amount_minor)}</dd>
              </div>
            ))}
            {bill.payments.map((p) => (
              <div key={p.id}>
                <dt>
                  <Cut className={own.one}>Paid, {methodWord.get(p.method)}</Cut>
                  <span className={own.from}>{at(p.taken_at)}</span>
                </dt>
                <dd>{`− ${money(p.amount_minor)}`}</dd>
              </div>
            ))}
            <div className={own.total}>
              <dt>Still to pay</dt>
              <dd className={bill.owed_minor ? own.owes : own.paid}>
                {bill.owed_minor ? money(bill.owed_minor) : 'Paid in full'}
              </dd>
            </div>
          </dl>
        )}
        {bill && bill.owed_minor > 0 && !bill.takes_payment && (
          <p className={styles.quiet}>The front desk collects this.</p>
        )}
        <StayRequests
          key={ordered}
          db={db}
          stayId={guest.stay_id}
          timezone={venue.timezone}
          kind={job === 'bar' ? 'bar_service' : 'room_service'}
        />
        {bill && bill.charges.length > 0 && show !== 'pay' && (
          <div className={own.lineActions}>
            <button type="button" className={styles.link} onClick={() => setShow('receipt')}>
              Receipt
            </button>
          </div>
        )}
        {show === 'pay' && bill ? (
          <PaymentForm
            db={db}
            stayId={guest.stay_id}
            currency={venue.currency}
            suggestMinor={bill.owed_minor}
            departments={[{ job, name, owedMinor: bill.owed_minor }]}
            only={job}
            onDone={(line) => {
              setShow(null)
              setSaved({ line, paid: true })
              void load()
              onChanged()
            }}
            onCancel={() => setShow(null)}
          />
        ) : (
          <div className={own.foot}>
            {problem && (
              <p className={styles.problem} role="alert">
                {problem}{' '}
                <button type="button" className={styles.link} onClick={() => void load()}>
                  Try again
                </button>
              </p>
            )}
            {saved && (
              <p className={styles.saved} role="status">
                {saved.line}{' '}
                {saved.paid && (
                  <button type="button" className={styles.link} onClick={() => setShow('receipt')}>
                    Receipt
                  </button>
                )}
              </p>
            )}
            <div className={`${styles.windowActions} ${own.mainActions}`}>
              <button type="button" className={styles.link} onClick={onClose}>
                Close
              </button>
              {bill && bill.owed_minor > 0 && bill.takes_payment && (
                <button
                  type="button"
                  className={own.secondary}
                  onClick={() => {
                    setSaved(null)
                    setShow('pay')
                  }}
                >
                  Take a payment
                </button>
              )}
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  setSaved(null)
                  setShow('order')
                }}
              >
                Take an order
              </button>
            </div>
          </div>
        )}
        {show === 'order' && (
          <PhoneOrder
            db={db}
            venueId={venue.id}
            currency={venue.currency}
            stayId={guest.stay_id}
            guest={guest.guest}
            room={guest.room}
            jobs={[{ job, name }]}
            onSent={(line) => {
              setShow(null)
              setSaved({ line, paid: false })
              setOrdered((n) => n + 1)
              void waiting.reload()
            }}
            onCancel={() => setShow(null)}
          />
        )}
        {show === 'receipt' && bill && (
          <ReceiptWindow
            venue={venue}
            sale={{
              guest: guest.guest,
              room: guest.room,
              from: name,
              input: departmentReceipt(bill.charges, bill.payments, bill.owed_minor),
            }}
            onClose={() => setShow(null)}
          />
        )}
      </div>
    </div>
  )
}
