// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory.test.ts: the sums and words for stock, with Anthony's own example.
 */
import { describe, expect, it } from 'vitest'
import {
  countedWhen,
  countOf,
  gapWords,
  packWords,
  shouldBe,
  stockState,
  toUsual,
  unitWords,
} from './inventory'

const beer = {
  unit: 'bottle',
  pack_size: 1,
  pack: 'bottle',
  case_word: 'crate' as const,
  case_size: 12,
}
const gin = { unit: 'shot', pack_size: 25, pack: 'bottle' }

describe('stock', () => {
  it('asks only for what brings it back to the usual level', () => {
    expect(toUsual(50, 500, beer)).toBe(450)
    expect(toUsual(60, 50, beer)).toBe(0)
    expect(toUsual(-3, 50, beer)).toBe(50)
  })
  it('asks for spirits in whole bottles only', () => {
    expect(toUsual(39, 75, gin)).toBe(25)
    expect(toUsual(64, 75, gin)).toBe(0)
  })
  it('says crates and bottles, bottles and shots', () => {
    expect(packWords(38, beer)).toBe('3 crates and 2 bottles')
    expect(packWords(24, beer)).toBe('2 crates')
    expect(packWords(1, beer)).toBe('1 bottle')
    expect(packWords(64, gin)).toBe('2 bottles and 14 shots')
    expect(unitWords(1200, beer)).toBe('1,200 bottles')
  })
  it('is low at a quarter, and finished at nothing', () => {
    expect([13, 12, 0, -1].map((n) => stockState(n, 48))).toEqual([
      'fine',
      'low',
      'finished',
      'finished',
    ])
  })
  it('counts crates and bottles, and leaves out what nobody typed', () => {
    expect(countOf({ packs: '3', loose: '2' }, beer)).toBe(38)
    expect(countOf({ packs: '', loose: '0' }, gin)).toBe(0)
    expect(countOf({ packs: '', loose: '' }, gin)).toBeNull()
    expect(countOf(undefined, gin)).toBeNull()
  })
  it('says how far a count is from what should be there', () => {
    expect(gapWords(10, 8, beer)).toBe('2 bottles short')
    expect(gapWords(10, 11, beer)).toBe('1 bottle more')
    expect(gapWords(39, 36, gin)).toBe('About 3 shots short')
    expect(gapWords(39, 39, gin)).toBe('As expected')
  })
  it("says when it was counted, by the hotel's own clock", () => {
    // 23:30 UTC on the 30th is already half past midnight on the 31st in Lagos.
    const now = new Date('2026-12-31T08:00:00Z')
    expect(countedWhen('2026-12-30T23:30:00Z', 'Africa/Lagos', now)).toBe('today at 00:30')
    expect(countedWhen('2026-12-30T22:40:00Z', 'Africa/Lagos', now)).toBe('yesterday at 23:40')
    expect(countedWhen('2026-12-28T22:40:00Z', 'Africa/Lagos', now)).toBe('28 Dec at 23:40')
    const newYear = new Date('2027-01-01T08:00:00Z')
    expect(countedWhen('2026-12-31T22:40:00Z', 'Africa/Lagos', newYear)).toBe('yesterday at 23:40')
  })
  it('knows what should be left', () => {
    expect(shouldBe({ start: 40, received: 24, sold: 51, wasted: 1 })).toBe(12)
  })
})
