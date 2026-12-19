// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { DISH_KINDS, closeDishes, kindsOf } from './dish-kinds'

const menu = [
  { name: 'Jollof rice and chicken', section: 'Mains', note: 'Smoky party jollof' },
  { name: 'Coconut rice', section: 'Mains', note: null },
  { name: 'Egusi soup', section: 'Soups', note: 'With pounded yam' },
  { name: 'Banga', section: 'Mains', note: null },
  { name: 'Goat meat pepper soup', section: 'Soups', note: null },
  { name: 'Chapman', section: 'Drinks', note: null },
  { name: 'Mojito', section: 'Cocktails', note: 'Mint and lime' },
  { name: 'Star lager', section: 'Beers', note: null },
  { name: 'Suya platter', section: 'Starters', note: null },
  { name: 'Crème brûlée', section: 'Desserts', note: null },
]
const close = (typed: string) => closeDishes(menu, typed).map((d) => d.name)

describe('kindsOf', () => {
  it('reads kinds from words and whole phrases', () => {
    expect(kindsOf('Ofada rice')).toEqual(['rice'])
    expect(kindsOf('native soup')).toEqual(['soups'])
    expect(kindsOf('Goat meat pepper soup')).toEqual(['soups', 'pepper_soup', 'meat'])
    expect(kindsOf('Pounded yam')).toContain('swallows')
  })

  it('never reads a word inside another word', () => {
    expect(kindsOf('Price list')).toEqual([])
    expect(kindsOf('Gingerbread')).toEqual([])
  })

  it('ignores case and accents, and gives nothing for nothing', () => {
    expect(kindsOf('CRÈME caramel')).toEqual(['desserts'])
    expect(kindsOf('   ')).toEqual([])
  })

  it('keeps the word list tidy: lowercase, no repeats within a kind', () => {
    for (const [kind, list] of Object.entries(DISH_KINDS)) {
      expect(kind).toMatch(/^[a-z_]+$/)
      expect(new Set(list).size).toBe(list.length)
      for (const phrase of list) expect(phrase).toBe(phrase.toLowerCase().trim())
    }
  })
})

describe('closeDishes', () => {
  it('offers rice dishes for ofada rice', () => {
    expect(close('ofada rice')).toEqual(['Coconut rice', 'Jollof rice and chicken'])
  })

  it('offers soups for native soup, even with no word in common', () => {
    expect(close('native soup')).toEqual(['Banga', 'Egusi soup', 'Goat meat pepper soup'])
    expect(close('ogbono')).toEqual(['Banga', 'Egusi soup', 'Goat meat pepper soup'])
  })

  it('puts the closest first', () => {
    expect(close('catfish pepper soup')[0]).toBe('Goat meat pepper soup')
  })

  it('finds drinks of the same kind', () => {
    expect(close('margarita')).toEqual(['Chapman', 'Mojito'])
    expect(close('guinness')).toEqual(['Star lager'])
  })

  it('offers nothing when the menu already matches, or the word is unknown', () => {
    expect(close('jollof')).toEqual([])
    expect(close('xyzzy')).toEqual([])
    expect(close('')).toEqual([])
  })

  it('keeps to six', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ name: `Rice ${i}`, section: 'Mains' }))
    expect(closeDishes(many, 'ofada')).toHaveLength(6)
  })
})
