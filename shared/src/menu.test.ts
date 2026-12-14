// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { everyWords, formatPrice, parsePrice, priceForEditing, sortSections } from './menu'

describe('parsePrice', () => {
  it('reads what staff type', () => {
    expect(parsePrice('4500')).toBe(450000)
    expect(parsePrice('4,500')).toBe(450000)
    expect(parsePrice(' ₦4,500 ')).toBe(450000)
    expect(parsePrice('4500.5')).toBe(450050)
    expect(parsePrice('4500.05')).toBe(450005)
    expect(parsePrice('0')).toBe(0)
  })
  it('keeps an empty price empty', () => {
    expect(parsePrice('')).toBeNull()
    expect(parsePrice('  ')).toBeNull()
  })
  it('refuses what is not clearly a number', () => {
    for (const bad of ['abc', '4.500.00', '-5', '4500.555', '1e5', '12345678901'])
      expect(typeof parsePrice(bad)).toBe('string')
  })
})

describe('formatPrice', () => {
  it('shows naira with thousands', () => {
    expect(formatPrice(450000)).toBe('₦4,500')
    expect(formatPrice(450050)).toBe('₦4,500.50')
    expect(formatPrice(0)).toBe('₦0')
    expect(formatPrice(150000000)).toBe('₦1,500,000')
  })
  it('shows other currencies and nothing for no price', () => {
    expect(formatPrice(1250, 'USD')).toBe('$12.50')
    expect(formatPrice(1000, 'XOF')).toBe('XOF 10')
    expect(formatPrice(null)).toBe('')
  })
  it('round trips through editing', () => {
    for (const minor of [0, 5, 450000, 450050, 99999999])
      expect(parsePrice(priceForEditing(minor))).toBe(minor)
  })
})

describe('everyWords', () => {
  it('says the interval plainly', () => {
    expect(everyWords(60)).toBe('Every hour')
    expect(everyWords(120)).toBe('Every 2 hours')
    expect(everyWords(30)).toBe('Every 30 minutes')
    expect(everyWords(90)).toBe('Every 90 minutes')
  })
})

describe('sortSections', () => {
  it('puts the usual sections in meal order, then others A to Z', () => {
    expect(sortSections(['Drinks', 'Wine', 'Mains', 'Starters', 'Cocktails', 'Mains'])).toEqual([
      'Starters',
      'Mains',
      'Drinks',
      'Cocktails',
      'Wine',
    ])
  })
})
