// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * history/TakingsPanel.tsx: the money taken for a period. The total first,
 * then cash, POS, transfer and card (with the cash to count), then room and
 * extras, then each payment, newest first.
 *
 * Why: the handover. The shape of Rhema's app/history money section: the
 * period at the top, "Taken by" for admin, the cash hint under the modes.
 *
 * Never: add money up here. public.takings answers, and front desk only
 * ever gets their own, whatever this screen asks for.
 */
'use client'

import { useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { formatPrice } from '@amara/shared'
import { METHODS } from '@/lib/stays/payments'
import {
  PERIODS,
  loadShiftStart,
  loadTakers,
  loadTakings,
  periodRange,
  type PeriodKey,
  type Taker,
  type Takings,
} from '@/lib/stays/takings'
import type { Venue } from '@/lib/venues/data'
import styles from '@/lib/ui/panels.module.css'
import own from './history.module.css'
import { Cut } from '@/lib/ui/Cut'

type Props = { db: SupabaseClient; venue: Venue; admin: boolean }

const PURPOSE_WORDS: Record<string, string> = { room: 'The bill', extra: 'Extras on the spot' }

export function TakingsPanel({ db, venue, admin }: Props) {
  const [period, setPeriod] = useState<PeriodKey>(admin ? 'today' : 'shift')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [shiftStart, setShiftStart] = useState<Date | null>(null)
  const [takers, setTakers] = useState<Taker[]>([])
  const [takenBy, setTakenBy] = useState('')
  const [takings, setTakings] = useState<Takings | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [tries, setTries] = useState(0)

  const money = (minor: number) => formatPrice(minor, venue.currency) || '0'
  const when = (d: Date, withDay = true) =>
    d.toLocaleString('en-GB', {
      timeZone: venue.timezone,
      ...(withDay ? { weekday: 'short', day: 'numeric', month: 'short' } : {}),
      hour: 'numeric',
      minute: '2-digit',
    })

  // ===== 1. The shift start, and (for admin) who takes payments ============
  useEffect(() => {
    let current = true
    void loadShiftStart(db).then((at) => current && setShiftStart(at))
    if (admin) void loadTakers(db, venue.id).then((list) => current && setTakers(list))
    return () => {
      current = false
    }
  }, [db, venue.id, admin])

  // The range, worked out again only when what decides it changes.
  const range = useMemo(
    () => periodRange(period, shiftStart, from, to),
    // tries: Try again asks for a fresh "now".
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [period, shiftStart, from, to, tries],
  )

  // ===== 2. Ask for the takings ==============================================
  useEffect(() => {
    if (!range) return
    let current = true
    void loadTakings(db, venue.id, range, admin && takenBy ? takenBy : null).then((answer) => {
      if (!current) return
      setProblem(answer.problem)
      if (answer.data) setTakings(answer.data)
    })
    return () => {
      current = false
    }
  }, [db, venue.id, range, admin, takenBy])

  const methodWord = new Map(METHODS.map((m) => [m.key as string, m.label]))
  const bucket = (key: string) => takings?.by_method.find((b) => b.key === key)
  const cash = bucket('cash')
  const chip = (on: boolean) => `${styles.choice} ${on ? styles.choiceOn : ''}`
  const who = admin
    ? takenBy
      ? `Taken by ${takers.find((t) => t.user_id === takenBy)?.full_name ?? 'one person'}`
      : 'Taken by everybody'
    : 'Money I took'

  return (
    <section className={styles.panel} aria-label="History">
      {/* ===== 3. The period, and who ===== */}
      <span className={styles.label} id="history-period">
        Show
      </span>
      <div className={styles.choices} role="group" aria-labelledby="history-period">
        {PERIODS.filter((p) => admin || !p.adminOnly).map((p) => (
          <button
            key={p.key}
            type="button"
            className={chip(period === p.key)}
            aria-pressed={period === p.key}
            onClick={() => setPeriod(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>
      {period === 'custom' && (
        <div className={own.custom}>
          <label className={styles.label}>
            From
            <input
              type="datetime-local"
              className={styles.field}
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className={styles.label}>
            To
            <input
              type="datetime-local"
              className={styles.field}
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
      )}
      {admin && takers.length > 0 && (
        <>
          <label className={styles.label} htmlFor="history-taken-by">
            Taken by
          </label>
          <select
            id="history-taken-by"
            className={styles.field}
            value={takenBy}
            onChange={(e) => setTakenBy(e.target.value)}
          >
            <option value="">Everybody</option>
            {takers.map((t) => (
              <option key={t.user_id} value={t.user_id}>
                {t.full_name}
              </option>
            ))}
          </select>
        </>
      )}
      <p className={styles.quiet}>
        {range
          ? period === 'shift'
            ? `Since you signed in: ${when(range.from)}`
            : `${when(range.from)} to ${when(range.to)}`
          : 'Choose a start and an end.'}
      </p>

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}{' '}
          <button type="button" className={styles.link} onClick={() => setTries((n) => n + 1)}>
            Try again
          </button>
        </p>
      )}

      {/* ===== 4. The total, then how it was paid ===== */}
      <h2 className={styles.subTitle}>{who}</h2>
      <div className={own.total}>
        <span>Total</span>
        <b>{takings ? money(takings.total) : '…'}</b>
        <small>
          {takings?.count ?? 0} payment{takings?.count === 1 ? '' : 's'}
        </small>
      </div>
      <div className={own.methods}>
        {METHODS.map((m) => {
          const b = bucket(m.key)
          return (
            <div key={m.key} className={`${own.method} ${m.key === 'cash' ? own.cash : ''}`}>
              <span>{m.label}</span>
              <b>{money(b?.amount ?? 0)}</b>
              <small>
                {b?.count ?? 0} payment{b?.count === 1 ? '' : 's'}
              </small>
            </div>
          )
        })}
      </div>
      {cash && cash.amount > 0 && (
        <p className={own.hint}>Count the cash in hand: it should be {money(cash.amount)}.</p>
      )}

      {/* ===== 5. What it was for, then each payment ===== */}
      {(takings?.by_purpose.length ?? 0) > 0 && (
        <dl className={own.lines}>
          {takings!.by_purpose.map((b) => (
            <div key={b.key}>
              <dt>{PURPOSE_WORDS[b.key] ?? b.key}</dt>
              <dd>{money(b.amount)}</dd>
            </div>
          ))}
        </dl>
      )}
      <h3 className={styles.subTitle}>Payments</h3>
      {takings && takings.payments.length === 0 ? (
        <p className={styles.quiet}>No payments in this period.</p>
      ) : (
        <ul className={own.list}>
          {(takings?.payments ?? []).map((p) => (
            <li key={p.id} className={own.item}>
              <span className={own.itemMain}>
                <Cut as="b" className={own.one}>
                  Room {p.room} · {p.guest}
                </Cut>
                <Cut as="small" className={own.one}>
                  {methodWord.get(p.method) ?? p.method}, {when(new Date(p.at))}
                  {admin && !takenBy ? ` · ${p.taken_by}` : ''}
                </Cut>
              </span>
              <b className={own.amount}>{money(p.amount)}</b>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
