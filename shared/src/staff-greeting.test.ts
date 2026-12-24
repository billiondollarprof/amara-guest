// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { dayPart, firstName, staffGreeting, workingDay } from './staff-greeting'

describe('dayPart', () => {
  it('splits the day at 5, 12, 17 and 22', () => {
    expect([4, 5, 11, 12, 16, 17, 21, 22, 0].map(dayPart)).toEqual([
      'night',
      'morning',
      'morning',
      'afternoon',
      'afternoon',
      'evening',
      'evening',
      'night',
      'night',
    ])
  })
})

describe('firstName', () => {
  it('takes the first word, and nothing for no name', () => {
    expect(firstName('  Amarachi  Okafor ')).toBe('Amarachi')
    expect(firstName(null)).toBe('')
    expect(firstName('   ')).toBe('')
  })
})

describe('workingDay', () => {
  it('turns at 5 in the morning at the venue, not at midnight', () => {
    const at = (iso: string) => workingDay(Date.parse(iso), 'Africa/Lagos')
    expect(at('2026-12-24T21:00:00Z')).toBe('2026-12-24') // 22:00
    expect(at('2026-12-25T01:00:00Z')).toBe('2026-12-24') // 02:00
    expect(at('2026-12-25T04:30:00Z')).toBe('2026-12-25') // 05:30
  })
})

describe('staffGreeting', () => {
  const HOUR = 3_600_000
  const PICKS = [0, 0.3, 0.6, 0.99, 1]
  const base = { hour: 9, name: 'Amarachi', first: false, last: null, pick: 0 }
  const title = (over: object) => staffGreeting({ ...base, ...over }).title

  it('says nice to meet you to a new account only', () => {
    expect(title({ first: true })).toBe('Nice to meet you, Amarachi')
    for (const hour of [2, 9, 14, 19])
      for (const awayMs of [null, 0, HOUR, 5 * HOUR, 200 * HOUR])
        for (const goodDone of [false, true])
          for (const pick of PICKS)
            expect(title({ hour, awayMs, goodDone, pick })).not.toMatch(/meet/)
  })

  it('the first time that day: Good morning, afternoon or evening', () => {
    for (const awayMs of [null, HOUR, 20 * HOUR]) {
      expect(title({ awayMs })).toBe('Good morning, Amarachi')
      expect(title({ awayMs, hour: 14 })).toBe('Good afternoon, Amarachi')
      expect(title({ awayMs, hour: 19 })).toBe('Good evening, Amarachi')
    }
  })

  it('back the same day: other words, and different ones after a break and after hours', () => {
    const said = (awayMs: number) =>
      new Set(
        PICKS.map((pick) => {
          const g = staffGreeting({ ...base, goodDone: true, awayMs, pick })
          return `${g.title} / ${g.line}`
        }),
      )
    const soon = said(HOUR)
    const later = said(5 * HOUR)
    expect(soon.size).toBeGreaterThan(2)
    expect(later.size).toBeGreaterThan(2)
    for (const words of [...soon, ...later]) expect(words).not.toMatch(/^Good (morning|aft|eve)/)
    for (const words of soon) expect(later).not.toContain(words)
  })

  it('back after days: it says so, day or night', () => {
    for (const hour of [9, 2])
      expect(staffGreeting({ ...base, hour, awayMs: 100 * HOUR }).line).toMatch(/a few days/)
  })

  it('never says the last title again', () => {
    for (const hour of [2, 9, 14, 19])
      for (const awayMs of [0, HOUR, 5 * HOUR, 100 * HOUR]) {
        let last = staffGreeting({ ...base, hour, awayMs, goodDone: true })
        for (const pick of [...PICKS, ...PICKS]) {
          const next = staffGreeting({ ...base, hour, awayMs, goodDone: true, last, pick })
          expect(next.title).not.toBe(last.title)
          last = next
        }
      }
  })

  it('reads cleanly with no name', () => {
    expect(title({ name: '' })).toBe('Good morning')
    expect(title({ name: '', first: true })).toBe('Nice to meet you')
    expect(title({ name: '', hour: 2 })).toBe('Night owl')
  })
})
