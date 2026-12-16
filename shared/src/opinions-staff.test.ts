// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { needsAttention, opinionCounts, opinionOrder, type StaffOpinion } from './opinions'

const o = (id: string, mood: 1 | 2 | 3 | 4 | 5, at: string, handled = false) => ({
  id,
  mood,
  created_at: `2026-12-${at}T10:00:00Z`,
  attended_at: handled ? '2026-12-16T09:00:00Z' : null,
})

describe('the staff list of Private Opinions', () => {
  it('needs attention only when unhappy and not handled', () => {
    expect(needsAttention(o('a', 1, '10'))).toBe(true)
    expect(needsAttention(o('a', 2, '10'))).toBe(true)
    expect(needsAttention(o('a', 2, '10', true))).toBe(false)
    expect(needsAttention(o('a', 3, '10'))).toBe(false)
  })

  it('puts unhandled unhappy ones first, each part newest first', () => {
    const list = [
      o('happy-new', 5, '15'),
      o('sad-old', 1, '10'),
      o('sad-new', 2, '14'),
      o('handled', 1, '16', true),
      o('ok', 3, '12'),
    ]
    expect(opinionOrder(list).map((x) => x.id)).toEqual([
      'sad-new',
      'sad-old',
      'handled',
      'happy-new',
      'ok',
    ])
  })

  it('leaves the list it was given as it was', () => {
    const list: StaffOpinion[] = [o('b', 5, '11'), o('a', 1, '10')]
    opinionOrder(list)
    expect(list.map((x) => x.mood)).toEqual([5, 1])
  })

  it('counts each face and those needing attention', () => {
    const counts = opinionCounts([
      o('a', 1, '10'),
      o('b', 1, '11', true),
      o('c', 5, '12'),
      o('d', 3, '12'),
    ])
    expect(counts).toEqual({ byMood: [2, 0, 1, 0, 1], attention: 1 })
  })
})
