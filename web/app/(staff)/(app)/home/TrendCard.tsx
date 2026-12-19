// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/TrendCard.tsx: "Arrivals" on Home: how many guests checked in today,
 * this week, this month or this year, the change on the period before,
 * the chart (AreaChart.tsx), and a short note beneath it that reads as if
 * an analyst wrote it (shared/trend.ts).
 *
 * Why: Anthony, 2026-12-18 (HOME-SCREEN.md section 4): how the hotel is
 * doing, as a trend, and the numbers the AI will read later. Studied:
 * Rhema's app/_home/SeenChart.tsx (the periods as one row of buttons, the
 * last chart shown at once while a fresh one loads).
 *
 * Never: show a number before the database gives it; write anything.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { slotLabel, trendNote, type TrendPeriod } from '@amara/shared'
import { loadArrivals, type Arrivals } from '@/lib/home/arrivals'
import { AreaChart } from './AreaChart'
import styles from './trend.module.css'

const PERIODS: { key: TrendPeriod; label: string; now: string; before: string }[] = [
  { key: 'day', label: 'Day', now: 'Today', before: 'yesterday' },
  { key: 'week', label: 'Week', now: 'Last 7 days', before: '7 days before' },
  { key: 'month', label: 'Month', now: 'Last 30 days', before: '30 days before' },
  { key: 'year', label: 'Year', now: 'Last 12 months', before: '12 months before' },
]

// The last chart shown for each venue and period, so coming back to Home
// draws it at once while a fresh one loads (Rhema's request 145).
const kept = new Map<string, Arrivals>()

function hourAt(timezone: string): number {
  const hour = new Intl.DateTimeFormat('en-GB', {
    hour: 'numeric',
    hour12: false,
    timeZone: timezone,
  }).format(new Date())
  return Number(hour) % 24
}

function longLabel(period: TrendPeriod, starts: string): string {
  const at = new Date(`${starts.slice(0, 19)}Z`)
  const say = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(at)
  if (period === 'day') return `${starts.slice(11, 13)}:00`
  if (period === 'year') return say({ month: 'long', year: 'numeric' })
  return say({ weekday: 'short', day: 'numeric', month: 'short' })
}

export function TrendCard({
  db,
  venueId,
  timezone,
}: {
  db: SupabaseClient
  venueId: string
  timezone: string
}) {
  const [period, setPeriod] = useState<TrendPeriod>('week')
  const [data, setData] = useState<Arrivals | null>(() => kept.get(`${venueId}:week`) ?? null)
  const [problem, setProblem] = useState<string | null>(null)

  // ===== 1. Load the chosen period, and again each minute ===================
  const load = useCallback(async () => {
    if (document.visibilityState !== 'visible') return
    const answer = await loadArrivals(db, venueId, period)
    if (answer.problem !== null) return setProblem(answer.problem)
    setProblem(null)
    kept.set(`${venueId}:${period}`, answer.data)
    setData(answer.data)
  }, [db, venueId, period])
  useEffect(() => {
    void Promise.resolve().then(load)
    const timer = setInterval(() => void load(), 60_000)
    return () => clearInterval(timer)
  }, [load])

  function choose(next: TrendPeriod) {
    setPeriod(next)
    setData(kept.get(`${venueId}:${next}`) ?? null)
  }

  // ===== 2. The numbers and the note ========================================
  const words = PERIODS.find((p) => p.key === period)!
  const values = data?.values ?? []
  const upTo = period === 'day' ? Math.min(hourAt(timezone), values.length - 1) : values.length - 1
  const sum = (list: number[]) => list.slice(0, upTo + 1).reduce((a, b) => a + b, 0)
  const total = data ? sum(values) : null
  const before = data ? sum(data.earlier) : null
  const change =
    total !== null && before !== null && before >= 10
      ? Math.round(((total - before) / before) * 100)
      : null
  const note = data
    ? trendNote({ period, starts: data.starts, values, earlier: data.earlier, upTo })
    : null

  return (
    <section className={styles.card} aria-labelledby="arrivals">
      <div className={styles.head}>
        <div className={styles.titles}>
          <h2 id="arrivals" className={styles.title}>
            Arrivals
          </h2>
          <p className={styles.sub}>Guests who checked in, {words.now.toLowerCase()}</p>
        </div>
        <div className={styles.figure}>
          <span className={styles.total}>{total ?? '…'}</span>
          {change !== null && change !== 0 && (
            <span className={change > 0 ? styles.up : styles.down}>
              {change > 0 ? '▲' : '▼'} {Math.abs(change)}%
            </span>
          )}
        </div>
      </div>

      <div className={styles.periods} role="group" aria-label="Period">
        {PERIODS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={period === p.key}
            onClick={() => choose(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {problem && !data ? (
        <p className={styles.problem} role="alert">
          {problem}{' '}
          <button type="button" onClick={() => void load()}>
            Try again
          </button>
        </p>
      ) : data ? (
        <>
          <AreaChart
            labels={data.starts.map((s) => slotLabel(period, s))}
            longLabels={data.starts.map((s) => longLabel(period, s))}
            values={values}
            earlier={data.earlier}
            upTo={upTo}
            beforeWords={period === 'day' ? 'yesterday' : `the ${words.before}`}
            summary={note ?? ''}
          />
          <div className={styles.legend} aria-hidden="true">
            <span className={styles.keyNow}>{words.now}</span>
            <span className={styles.keyBefore}>
              {words.before.charAt(0).toUpperCase() + words.before.slice(1)}
            </span>
          </div>
          <p className={styles.note}>{note}</p>
        </>
      ) : (
        <div className={styles.waiting} aria-hidden="true" />
      )}
    </section>
  )
}
