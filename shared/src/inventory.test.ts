// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory.test.ts: the sums and words for stock, with Anthony's own example.
 */
import { describe, expect, it } from 'vitest'
import { packWords, shouldBe, stockState, toUsual, unitWords } from './inventory'

const beer = { unit: 'bottle', pack_size: 12, pack: 'crate' }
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
  it('knows what should be left', () => {
    expect(shouldBe({ start: 40, received: 24, sold: 51, wasted: 1 })).toBe(12)
  })
})
