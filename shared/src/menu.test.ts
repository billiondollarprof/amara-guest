// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import {
  everyWords,
  findDishes,
  formatPrice,
  parsePrice,
  priceForEditing,
  sortSections,
  withCommas,
} from './menu'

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

describe('finding a dish as you type', () => {
  const menu = [
    { name: 'Jollof rice and chicken', section: 'Mains', note: 'Smoky party jollof' },
    { name: 'Crème brûlée', section: 'Desserts', note: null },
    { name: 'Chapman', section: 'Drinks' },
    { name: 'Pepper soup', section: 'Soups', note: 'Goat meat' },
  ]
  const names = (typed: string) => findDishes(menu, typed).map((d) => d.name)
  it('finds by the first letters of any word', () => {
    expect(names('jol')).toEqual(['Jollof rice and chicken'])
    expect(names('rice chick')).toEqual(['Jollof rice and chicken'])
    expect(names('CHAP')).toEqual(['Chapman'])
  })
  it('reads the section and the line too', () => {
    expect(names('drinks')).toEqual(['Chapman'])
    expect(names('goat')).toEqual(['Pepper soup'])
  })
  it('ignores accents, and needs every word', () => {
    expect(names('creme brulee')).toEqual(['Crème brûlée'])
    expect(names('jollof soup')).toEqual([])
  })
  it('matches the start of a word, not the middle', () => {
    expect(names('pman')).toEqual([])
  })
  it('gives everything for nothing typed, or only spaces and marks', () => {
    expect(names('')).toHaveLength(4)
    expect(names('  ,. ')).toHaveLength(4)
  })
})

describe('withCommas', () => {
  it('groups the naira, and reads back the same', () => {
    expect(withCommas('695700')).toBe('695,700')
    expect(withCommas('1234567.05')).toBe('1,234,567.05')
    expect(withCommas('900')).toBe('900')
    expect(withCommas('')).toBe('')
    expect(parsePrice(withCommas('1234567.05'))).toBe(123456705)
  })
})
