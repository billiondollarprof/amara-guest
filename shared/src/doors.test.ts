// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * doors.test.ts: the Concierge's six buttons lose nothing and show nothing
 * empty.
 *
 * Why: a service no button leads to is a service the guest cannot ask for.
 *
 * Never: depend on the TV page.
 */
import { describe, expect, it } from 'vitest'
import { CONCIERGE_ITEMS } from './concierge'
import { conciergeDoors } from './doors'

const titles = (off: string[], info = true) => conciergeDoors(off, info).map((d) => d.title)

describe('the six buttons', () => {
  it('food first, then drinks, and Good to know last', () => {
    expect(titles([])).toEqual([
      'Order food',
      'Order drinks',
      'Housekeeping',
      'Front desk',
      'Taxi and airport',
      'Good to know',
    ])
  })
  it('leads to every service once, however many are off', () => {
    const kinds = CONCIERGE_ITEMS.map((i) => i.kind)
    for (const off of [[], ...kinds.map((k) => [k]), kinds.slice(0, 6)]) {
      const reached = conciergeDoors(off, true).flatMap((d) => d.items.map((i) => i.kind))
      expect([...reached].sort()).toEqual(
        kinds.filter((k) => !(off as string[]).includes(k)).sort(),
      )
    }
  })
  it('never shows an empty button', () => {
    expect(titles(['taxi', 'airport', 'room_service'])).toEqual([
      'Order drinks',
      'Housekeeping',
      'Front desk',
      'Good to know',
    ])
    expect(
      titles(
        CONCIERGE_ITEMS.map((i) => i.kind),
        false,
      ),
    ).toEqual([])
  })
  it('a group with one thing left is that thing', () => {
    const [ride] = conciergeDoors(['taxi'], false).filter((d) => d.key === 'rides')
    expect(ride?.title).toBe('Airport transfer')
    expect(ride?.items).toHaveLength(1)
  })
  it('the line names what is behind it, and nothing switched off', () => {
    const line = (off: string[]) =>
      conciergeDoors(off, false).find((d) => d.key === 'housekeeping')?.line
    expect(line([])).toBe('Towels, pillows, cleaning, laundry')
    expect(line(['towels', 'laundry'])).toBe('Pillows, cleaning, toiletries')
  })
})
