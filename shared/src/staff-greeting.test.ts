// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { dayPart, firstName, staffGreeting } from './staff-greeting'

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

describe('staffGreeting', () => {
  const base = { hour: 9, name: 'Amarachi', first: false, last: null, pick: 0 }

  it('says nice to meet you the first time', () => {
    expect(staffGreeting({ ...base, first: true })).toBe('Nice to meet you, Amarachi')
  })

  it('greets by the hour and by name', () => {
    expect(staffGreeting(base)).toBe('Good morning, Amarachi')
    expect(staffGreeting({ ...base, hour: 14 })).toBe('Good afternoon, Amarachi')
    expect(staffGreeting({ ...base, hour: 19 })).toBe('Good evening, Amarachi')
    expect(staffGreeting({ ...base, hour: 2 })).toBe('Night owl, Amarachi')
  })

  it('never repeats the last greeting', () => {
    for (const pick of [0, 0.3, 0.6, 0.99, 1]) {
      expect(staffGreeting({ ...base, last: 'Good morning, Amarachi', pick })).not.toBe(
        'Good morning, Amarachi',
      )
    }
  })

  it('varies with the pick', () => {
    const seen = new Set([0, 0.5, 0.9].map((pick) => staffGreeting({ ...base, pick })))
    expect(seen.size).toBe(3)
  })

  it('reads cleanly with no name', () => {
    expect(staffGreeting({ ...base, name: '' })).toBe('Good morning')
    expect(staffGreeting({ ...base, name: '', first: true })).toBe('Nice to meet you')
    expect(staffGreeting({ ...base, name: '', hour: 2 })).toBe('Night owl')
  })
})
