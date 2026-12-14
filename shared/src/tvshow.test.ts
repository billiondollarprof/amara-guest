// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { menuPages, thanksDue, type ShowDish } from './tvshow'

const dish = (section: string, name: string): ShowDish => ({
  section,
  name,
  priceMinor: 100,
  note: null,
})

describe('menuPages', () => {
  it('puts sections in meal order and splits a long one', () => {
    const dishes = [
      dish('Drinks', 'Chapman'),
      ...['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((n) => dish('Mains', n)),
      dish('Starters', 'Snail'),
    ]
    const pages = menuPages(dishes)
    expect(pages.map((p) => `${p.section} ${p.part}/${p.parts} ${p.dishes.length}`)).toEqual([
      'Starters 1/1 1',
      'Mains 1/2 5',
      'Mains 2/2 2',
      'Drinks 1/1 1',
    ])
    // The order the restaurant set is kept inside a section.
    expect(pages[1]!.dishes.map((d) => d.name).join('')).toBe('ABCDE')
  })
  it('gives no pages for an empty menu', () => {
    expect(menuPages([])).toEqual([])
  })
})

describe('thanksDue', () => {
  it('is due once the interval has passed, not before', () => {
    const start = 1_000_000
    expect(thanksDue(start, start + 59 * 60_000, 60)).toBe(false)
    expect(thanksDue(start, start + 60 * 60_000, 60)).toBe(true)
    expect(thanksDue(start, start + 15 * 60_000, 15)).toBe(true)
  })
})
