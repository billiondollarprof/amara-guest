// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
// sharpen.test.ts: edges get crisper, flat areas and colours stay as they were.
import { describe, expect, it } from 'vitest'
import { STRONG, sharpen } from './sharpen'

// A picture of grey dots from rows of numbers.
function picture(rows: number[][]): Uint8ClampedArray {
  return new Uint8ClampedArray(rows.flat().flatMap((v) => [v, v, v, 255]))
}
const at = (d: Uint8ClampedArray, w: number, x: number, y: number) => d[(y * w + x) * 4]!

describe('sharpen', () => {
  it('pulls the two sides of an edge apart', () => {
    const d = picture(Array.from({ length: 5 }, () => [80, 80, 80, 160, 160, 160]))
    sharpen(d, 6, 5, STRONG)
    expect(at(d, 6, 2, 2)).toBeLessThan(80)
    expect(at(d, 6, 3, 2)).toBeGreaterThan(160)
    expect(at(d, 6, 1, 2)).toBe(80)
  })
  it('leaves grain alone', () => {
    const rows = Array.from({ length: 5 }, (_, y) =>
      Array.from({ length: 5 }, (_, x) => 120 + ((x + y) % 2) * 2),
    )
    const d = picture(rows)
    const before = [...d]
    sharpen(d, 5, 5, STRONG)
    expect([...d]).toEqual(before)
  })
  it('never moves a dot by more than 24, and never touches see-through', () => {
    const d = picture(Array.from({ length: 5 }, () => [100, 100, 100, 200, 200]))
    sharpen(d, 5, 5, STRONG)
    expect(at(d, 5, 2, 2)).toBeGreaterThanOrEqual(76)
    expect(d[3]).toBe(255)
    expect(d[(2 * 5 + 2) * 4 + 3]).toBe(255)
  })
  it('moves red, green and blue together, so a colour stays its colour', () => {
    const d = new Uint8ClampedArray(5 * 5 * 4)
    for (let i = 0; i < 25; i++) d.set(i % 5 < 3 ? [60, 90, 70, 255] : [150, 180, 160, 255], i * 4)
    sharpen(d, 5, 5, STRONG)
    const p = (2 * 5 + 2) * 4
    expect(d[p + 1]! - d[p]!).toBe(30)
    expect(d[p + 2]! - d[p]!).toBe(10)
  })
  it('a picture too small to have an inside is left as it is', () => {
    const d = picture([[1, 200]])
    sharpen(d, 2, 1, STRONG)
    expect(at(d, 2, 1, 0)).toBe(200)
  })
})
