// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { niceTop, smoothPath } from './curve'

describe('niceTop', () => {
  it('rounds up to twice a round step, close above the highest', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 9, 13, 21, 29, 45, 99, 101, 450].map(niceTop)).toEqual([
      2, 2, 2, 4, 4, 6, 6, 8, 10, 16, 30, 30, 50, 100, 120, 500,
    ])
  })

  it('always has a whole number in the middle, and room for the highest', () => {
    for (let v = 0; v < 2000; v++) {
      const top = niceTop(v)
      expect(Number.isInteger(top / 2)).toBe(true)
      expect(top).toBeGreaterThanOrEqual(v)
    }
  })
})

describe('smoothPath', () => {
  it('handles nothing and one point', () => {
    expect(smoothPath([])).toBe('')
    expect(smoothPath([[5, 7]])).toBe('M5 7')
  })

  it('passes through every point', () => {
    const d = smoothPath([
      [0, 10],
      [10, 0],
      [20, 10],
    ])
    expect(d.startsWith('M0 10C')).toBe(true)
    expect(d).toContain(' 10 0C')
    expect(d.endsWith(' 20 10')).toBe(true)
  })

  it('never swings past a peak or below a flat floor', () => {
    // y grows downward on screen: 100 is nought, 0 the top.
    const d = smoothPath([
      [0, 100],
      [10, 100],
      [20, 0],
      [30, 100],
      [40, 100],
    ])
    const ys = [...d.matchAll(/[MC ]?(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2]))
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...ys)).toBeLessThanOrEqual(100)
  })
})
