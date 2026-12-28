// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/insights/arrivals.ts: how many guests checked in, slot by slot, for the
 * chart on Insights (the database function guest_arrivals,
 * 20261219090000_arrivals.sql).
 *
 * Why: the database counts, so a year of a busy hotel is 24 numbers on the
 * wire. The chart only draws them.
 *
 * Never: guess a number while loading; ask for anything but counts.
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { TrendPeriod } from '@amara/shared'

export type Arrivals = {
  // This period's slots, oldest first: local start, and how many came.
  starts: string[]
  values: number[]
  // The period before, slot for slot.
  earlier: number[]
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }
type Row = { starts: string; arrivals: number; earlier: boolean }

export async function loadArrivals(
  db: SupabaseClient,
  venueId: string,
  period: TrendPeriod,
): Promise<Answer<Arrivals>> {
  const { data, error } = await db.rpc('guest_arrivals', { p_venue_id: venueId, p_period: period })
  if (error) {
    const m = (error.message ?? '').toLowerCase()
    return {
      data: null,
      problem: noConnection(m)
        ? 'No connection. Check the internet, then try again.'
        : 'The chart did not load. Please try again.',
    }
  }
  const rows = (data ?? []) as Row[]
  const now = rows.filter((r) => !r.earlier)
  return {
    data: {
      starts: now.map((r) => r.starts),
      values: now.map((r) => Number(r.arrivals) || 0),
      earlier: rows.filter((r) => r.earlier).map((r) => Number(r.arrivals) || 0),
    },
    problem: null,
  }
}
