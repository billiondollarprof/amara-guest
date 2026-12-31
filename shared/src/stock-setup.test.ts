// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * stock-setup.test.ts: shots and glasses in a bottle, and what a sale takes.
 */
import { describe, expect, it } from 'vitest'
import { givenBy, packWords } from './inventory'
import { saleTakes, sizeWords, suggestPours } from './stock-setup'

const wine = { unit: 'glass', pack_size: 5, pack: 'bottle' }
const beer = {
  unit: 'bottle',
  pack_size: 1,
  pack: 'bottle',
  case_word: 'crate' as const,
  case_size: 12,
}

describe('one bottle', () => {
  it('suggests whole pours from the label', () => {
    expect(suggestPours(700, 25)).toBe(28)
    expect(suggestPours(700, 30)).toBe(23)
    expect(suggestPours(750, 150)).toBe(5)
    expect(suggestPours(750, 175)).toBe(4)
    expect(suggestPours(0, 25)).toBe(0)
    expect(suggestPours(700, 0)).toBe(0)
  })
  it('says the size as the label does', () => {
    expect([375, 700, 1000, 1500].map(sizeWords)).toEqual([
      '37.5 cl',
      '70 cl',
      '1 litre',
      '1.5 litres',
    ])
  })
  it('takes a glass or the whole bottle from the same stock', () => {
    expect(saleTakes('pour', wine)).toBe(1)
    expect(saleTakes('bottle', wine)).toBe(5)
    expect(saleTakes('bottle', beer)).toBe(1)
  })
  it('gives wine out by the bottle, and says glasses properly', () => {
    expect(givenBy(wine)).toBe(5)
    expect(packWords(13, wine)).toBe('2 bottles and 3 glasses')
    expect(packWords(1, wine)).toBe('1 glass')
  })
})
