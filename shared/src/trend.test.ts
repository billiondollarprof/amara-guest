// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { slotLabel, trendNote } from './trend'

// 7 days ending Saturday 19 December 2026.
const week = [13, 14, 15, 16, 17, 18, 19].map((d) => `2026-12-${d}T00:00:00`)

describe('slotLabel', () => {
  it('names each slot the way the period needs', () => {
    expect(slotLabel('day', '2026-12-19T14:00:00')).toBe('14:00')
    expect(slotLabel('week', week[5]!)).toBe('Fri')
    expect(slotLabel('month', week[5]!)).toBe('18 Dec')
    expect(slotLabel('year', '2026-08-01T00:00:00')).toBe('Aug')
  })
})

describe('trendNote', () => {
  const base = { period: 'week' as const, starts: week, upTo: 6 }

  it('gives a per cent when the week before had 10 or more', () => {
    expect(
      trendNote({ ...base, values: [2, 3, 1, 2, 3, 6, 1], earlier: [2, 2, 2, 2, 2, 3, 3] }),
    ).toBe(
      '18 guests arrived in the last 7 days, up 13 per cent on the 7 days before. Busiest on Friday, with 6.',
    )
  })

  it('says down, and about the same', () => {
    expect(
      trendNote({ ...base, values: [1, 1, 1, 1, 1, 1, 1], earlier: [2, 2, 2, 2, 2, 2, 2] }),
    ).toBe('7 guests arrived in the last 7 days, down 50 per cent on the 7 days before.')
    expect(
      trendNote({ ...base, values: [10, 0, 0, 0, 0, 0, 0], earlier: [0, 0, 0, 0, 0, 0, 10] }),
    ).toBe(
      '10 guests arrived in the last 7 days, about the same as the 7 days before. Busiest on Sunday, with 10.',
    )
  })

  it('uses plain differences for small numbers', () => {
    expect(
      trendNote({ ...base, values: [0, 0, 0, 0, 0, 1, 1], earlier: [0, 0, 0, 1, 0, 0, 0] }),
    ).toBe('2 guests arrived in the last 7 days, 1 more than the 7 days before.')
    expect(
      trendNote({ ...base, values: [0, 0, 0, 0, 0, 0, 1], earlier: [0, 0, 0, 1, 0, 0, 0] }),
    ).toBe('1 guest arrived in the last 7 days, the same as the 7 days before.')
  })

  it('handles nothing, and nothing before', () => {
    const none = [0, 0, 0, 0, 0, 0, 0]
    expect(trendNote({ ...base, values: none, earlier: none })).toBe(
      'No guests arrived in the last 7 days.',
    )
    expect(trendNote({ ...base, values: none, earlier: [0, 0, 4, 0, 0, 0, 0] })).toBe(
      'No guests arrived in the last 7 days, against 4 the 7 days before.',
    )
    expect(trendNote({ ...base, values: [0, 0, 0, 0, 0, 0, 2], earlier: none })).toBe(
      '2 guests arrived in the last 7 days, with none the 7 days before.',
    )
  })

  it('names no busiest slot when two share the top', () => {
    expect(
      trendNote({ ...base, values: [3, 0, 0, 3, 0, 0, 0], earlier: [0, 0, 0, 0, 0, 0, 6] }),
    ).toBe('6 guests arrived in the last 7 days, the same as the 7 days before.')
  })

  it('sets today against yesterday up to the same hour only', () => {
    const hours = Array.from(
      { length: 24 },
      (_, h) => `2026-12-19T${String(h).padStart(2, '0')}:00:00`,
    )
    const values = Array(24).fill(0)
    values[9] = 3
    values[10] = 1
    const earlier = Array(24).fill(0)
    earlier[8] = 1
    earlier[20] = 9
    expect(trendNote({ period: 'day', starts: hours, values, earlier, upTo: 10 })).toBe(
      '4 guests arrived today, 3 more than yesterday by this hour. Busiest around 09:00, with 3.',
    )
    expect(
      trendNote({ period: 'day', starts: hours, values: Array(24).fill(0), earlier, upTo: 10 }),
    ).toBe('No guests have arrived today yet, against 1 yesterday by this hour.')
  })

  it('names the month for a year', () => {
    const months = Array.from(
      { length: 12 },
      (_, m) => `2026-${String(m + 1).padStart(2, '0')}-01T00:00:00`,
    )
    const values = [1, 1, 1, 1, 1, 1, 1, 9, 1, 1, 1, 1]
    expect(trendNote({ period: 'year', starts: months, values, earlier: values, upTo: 11 })).toBe(
      '20 guests arrived in the last 12 months, about the same as the 12 months before. Busiest in August, with 9.',
    )
  })
})
