// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { isBack, gridMove, isOk } from './remote'

describe('the remote on the Concierge grid', () => {
  it('moves across a grid of 10 tiles, 4 wide, and never wraps', () => {
    expect(gridMove(0, 'ArrowRight', 10, 4)).toBe(1)
    expect(gridMove(3, 'ArrowRight', 10, 4)).toBe(3)
    expect(gridMove(4, 'ArrowLeft', 10, 4)).toBe(4)
    expect(gridMove(1, 'ArrowDown', 10, 4)).toBe(5)
    expect(gridMove(7, 'ArrowDown', 10, 4)).toBe(7)
    expect(gridMove(9, 'ArrowRight', 10, 4)).toBe(9)
    expect(gridMove(5, 'ArrowUp', 10, 4)).toBe(1)
    expect(gridMove(1, 'ArrowUp', 10, 4)).toBe(1)
    expect(gridMove(0, 'ArrowDown', 0, 4)).toBe(0)
  })
  it('knows OK and every kind of Back', () => {
    expect(isOk('Enter')).toBe(true)
    expect(isOk('a')).toBe(false)
    for (const k of ['Escape', 'Backspace', 'GoBack', 'BrowserBack']) expect(isBack(k)).toBe(true)
  })
})
