// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { GOLD_LIST_FROM_VISIT, welcomeKind, welcomeLines } from './greeting'

describe('welcomeKind', () => {
  it('greets a first visit as first', () => {
    expect(welcomeKind(1)).toBe('first')
  })
  it('greets the second visit as a return', () => {
    expect(welcomeKind(2)).toBe('return')
  })
  it('greets the third visit and after as loyal, the Gold List visit', () => {
    expect(GOLD_LIST_FROM_VISIT).toBe(3)
    expect(welcomeKind(3)).toBe('loyal')
    expect(welcomeKind(40)).toBe('loyal')
  })
  it('never says welcome back on bad data', () => {
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(welcomeKind(bad)).toBe('first')
    }
  })
})

describe('welcomeLines', () => {
  it('uses the name as typed, trimmed', () => {
    expect(welcomeLines('first', '  Mr Anthony ', 'Hotel One').title).toBe('Welcome, Mr Anthony')
  })
  it('keeps a name with an emoji or accents whole', () => {
    expect(welcomeLines('return', 'Chiamaka Ọkọ 🌟', 'X').title).toBe(
      'Welcome back, Chiamaka Ọkọ 🌟',
    )
  })
  it('falls back when the name is empty', () => {
    expect(welcomeLines('loyal', '   ', 'X').title).toBe('Welcome home')
  })
  it('never uses an em dash in copy', () => {
    for (const kind of ['first', 'return', 'loyal'] as const) {
      const { title, line } = welcomeLines(kind, 'A', 'B')
      expect(title + line).not.toMatch(/[–—]/)
    }
  })
})
