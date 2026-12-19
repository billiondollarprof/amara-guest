// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * trend.ts: the arrivals chart on Home: the labels under it, and the short
 * note beneath it that reads as if an analyst wrote it ("18 guests arrived
 * in the last 7 days, up 12 per cent on the 7 days before. Busiest on
 * Friday, with 6.").
 *
 * Why: Anthony, 2026-12-18 (docs/product/HOME-SCREEN.md): until the AI
 * exists, code writes the note, and it must be true to the numbers.
 *
 * Never: say anything the numbers do not show. A per cent is only given
 * when the earlier period had at least 10 guests (a small number makes a
 * big per cent mean nothing); a busiest slot only when one stands alone.
 */

// 1. The four periods (the database function guest_arrivals).
export type TrendPeriod = 'day' | 'week' | 'month' | 'year'

// 2. A slot's start is the venue's local time, "2026-12-19T14:00:00".
//    Read it as written: no time zone moves it.
function parts(starts: string): Date {
  return new Date(`${starts.slice(0, 19)}Z`)
}
function say(starts: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(parts(starts))
}

// 3. The label under the chart for one slot.
export function slotLabel(period: TrendPeriod, starts: string): string {
  if (period === 'day') return `${starts.slice(11, 13)}:00`
  if (period === 'week') return say(starts, { weekday: 'short' })
  if (period === 'month') return say(starts, { day: 'numeric', month: 'short' })
  return say(starts, { month: 'short' })
}

// 4. The words for each period, and for the one before it.
const NOW: Record<TrendPeriod, string> = {
  day: 'today',
  week: 'in the last 7 days',
  month: 'in the last 30 days',
  year: 'in the last 12 months',
}
const BEFORE: Record<TrendPeriod, string> = {
  day: 'yesterday by this hour',
  week: 'the 7 days before',
  month: 'the 30 days before',
  year: 'the 12 months before',
}

function guests(n: number): string {
  return n === 1 ? '1 guest' : `${n} guests`
}

function busiestWords(period: TrendPeriod, starts: string): string {
  if (period === 'day') return `around ${starts.slice(11, 13)}:00`
  if (period === 'week') return `on ${say(starts, { weekday: 'long' })}`
  if (period === 'month') return `on ${say(starts, { day: 'numeric', month: 'long' })}`
  return `in ${say(starts, { month: 'long' })}`
}

// 5. The note. starts and values are this period's slots, oldest first;
//    earlier holds the period before, slot for slot. upTo is the last slot
//    that has begun (for today, the hour now), so today is set against
//    yesterday up to the same hour, never against all of yesterday.
export function trendNote({
  period,
  starts,
  values,
  earlier,
  upTo,
}: {
  period: TrendPeriod
  starts: string[]
  values: number[]
  earlier: number[]
  upTo: number
}): string {
  const sum = (list: number[]) => list.slice(0, upTo + 1).reduce((a, b) => a + b, 0)
  const now = sum(values)
  const before = sum(earlier)

  // a. How many, against the period before.
  let first: string
  if (now === 0 && before === 0) {
    first =
      period === 'day' ? 'No guests have arrived today yet.' : `No guests arrived ${NOW[period]}.`
  } else if (now === 0) {
    first =
      period === 'day'
        ? `No guests have arrived today yet, against ${before} ${BEFORE.day}.`
        : `No guests arrived ${NOW[period]}, against ${before} ${BEFORE[period]}.`
  } else if (before === 0) {
    first = `${guests(now)} arrived ${NOW[period]}, with none ${BEFORE[period]}.`
  } else if (before >= 10) {
    const change = Math.round(((now - before) / before) * 100)
    const how =
      change === 0
        ? `about the same as ${BEFORE[period]}`
        : `${change > 0 ? 'up' : 'down'} ${Math.abs(change)} per cent on ${BEFORE[period]}`
    first = `${guests(now)} arrived ${NOW[period]}, ${how}.`
  } else {
    const gap = now - before
    const how =
      gap === 0
        ? `the same as ${BEFORE[period]}`
        : `${Math.abs(gap)} ${gap > 0 ? 'more' : 'fewer'} than ${BEFORE[period]}`
    first = `${guests(now)} arrived ${NOW[period]}, ${how}.`
  }

  // b. The busiest slot, only when one stands alone above the rest.
  const shown = values.slice(0, upTo + 1)
  const top = Math.max(0, ...shown)
  const atTop = shown.filter((v) => v === top).length
  if (now < 3 || top < 2 || atTop !== 1) return first
  const where = shown.indexOf(top)
  return `${first} Busiest ${busiestWords(period, starts[where] ?? '')}, with ${top}.`
}
