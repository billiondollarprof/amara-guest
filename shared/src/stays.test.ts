// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { checkedInLine, isGold, visitWords } from './stays'

describe('visitWords', () => {
  it('names the first two, numbers the rest', () => {
    expect(visitWords(1)).toBe('First visit')
    expect(visitWords(2)).toBe('Second visit')
    expect(visitWords(7)).toBe('Visit 7')
  })
  it('bad numbers read as a first visit', () => {
    expect(visitWords(0)).toBe('First visit')
    expect(visitWords(Number.NaN)).toBe('First visit')
  })
})

describe('checkedInLine', () => {
  it('says where the guest is and which visit', () => {
    expect(checkedInLine('Ada Obi', '101', 1)).toBe('Ada Obi is in 101. First visit.')
    expect(checkedInLine('Ada Obi', '101', 2)).toBe('Ada Obi is in 101. Second visit.')
  })
  it('says the Gold List on the third visit and after', () => {
    expect(checkedInLine('Ada Obi', '101', 3)).toBe(
      'Ada Obi is in 101. Visit 3, and now on the Gold List.',
    )
    expect(checkedInLine('Ada Obi', '101', 5)).toBe('Ada Obi is in 101. Visit 5, on the Gold List.')
    expect(isGold(2)).toBe(false)
  })
})
