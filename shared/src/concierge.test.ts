// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CONCIERGE_GROUPS,
  CONCIERGE_ITEMS,
  clockWords,
  conciergeOffer,
  dialFor,
  mayServe,
  requestJob,
  requestLine,
  requestOrder,
  requestWords,
} from './concierge'

describe('the Concierge list', () => {
  it('is the same list the database keeps', () => {
    const sql = readFileSync(
      // The newest list: the departments added Drinks (bar_service).
      new URL('../../supabase/migrations/20261216190000_departments.sql', import.meta.url),
      'utf8',
    )
    const kinds = /select array\[([^\]]+)\]::text\[\]/.exec(sql)![1]!.match(/'([a-z_]+)'/g)!
    expect(kinds.map((k) => k.slice(1, -1)).sort()).toEqual(
      CONCIERGE_ITEMS.map((i) => i.kind).sort(),
    )
  })

  it('offers wake up times the database takes, 4 am to 11:30 am', () => {
    const wake = CONCIERGE_ITEMS.find((i) => i.kind === 'wake_up')!.choices!
    expect(wake).toHaveLength(16)
    expect(wake[0]).toEqual(['04:00', '4 am'])
    expect(wake[15]).toEqual(['11:30', '11:30 am'])
    for (const [value] of wake) expect(value).toMatch(/^(0[4-9]|1[01]):[03]0$/)
  })

  it('puts every item in a known group, and leaves out what is switched off', () => {
    for (const i of CONCIERGE_ITEMS) expect(CONCIERGE_GROUPS).toContain(i.group)
    const offer = conciergeOffer(['taxi', 'laundry'])
    expect(offer.map((i) => i.kind)).not.toContain('taxi')
    expect(offer).toHaveLength(CONCIERGE_ITEMS.length - 2)
  })

  it('reads a request in plain words', () => {
    expect(requestWords('towels', null)).toBe('Fresh towels')
    expect(requestWords('wake_up', '06:30')).toBe('Wake up call, 6:30 am')
    expect(requestWords('late_checkout', '14:00')).toBe('Late checkout, until 2 pm')
    expect(requestWords('taxi', 'now')).toBe('A taxi, as soon as possible')
    expect(requestWords('taxi', '30')).toBe('A taxi, in 30 minutes')
    expect(requestWords('mystery', null)).toBe('mystery')
    expect(clockWords('12:00')).toBe('12 noon')
  })

  it('lists waiting requests oldest first, then done ones newest first', () => {
    const r = (id: string, askedAt: string, doneAt: string | null = null) => ({
      id,
      askedAt,
      doneAt,
    })
    const order = requestOrder([
      r('late', '2026-12-16T10:00:00Z'),
      r('done-early', '2026-12-16T08:00:00Z', '2026-12-16T08:10:00Z'),
      r('early', '2026-12-16T09:00:00Z'),
      r('done-late', '2026-12-16T07:00:00Z', '2026-12-16T09:30:00Z'),
    ])
    expect(order.map((x) => x.id)).toEqual(['early', 'late', 'done-late', 'done-early'])
  })
})

describe('who does each request', () => {
  it('is the same split the database makes', () => {
    const sql = readFileSync(
      new URL('../../supabase/migrations/20261216190000_departments.sql', import.meta.url),
      'utf8',
    )
    const house = /then 'bar'\s+when p_kind in \(([^)]+)\) then 'housekeeping'/.exec(sql)![1]!
    for (const item of CONCIERGE_ITEMS) {
      const want =
        item.kind === 'room_service'
          ? 'kitchen'
          : item.kind === 'bar_service'
            ? 'bar'
            : house.includes(`'${item.kind}'`)
              ? 'housekeeping'
              : 'front_desk'
      expect(requestJob(item.kind)).toBe(want)
    }
  })
  it('lets each job pick up its own, and the desk anything', () => {
    expect(mayServe('kitchen', false, 'room_service')).toBe(true)
    expect(mayServe('kitchen', false, 'towels')).toBe(false)
    expect(mayServe('housekeeping', false, 'taxi')).toBe(false)
    expect(mayServe('bar', false, 'room_service')).toBe(false)
    expect(mayServe('front_desk', true, 'towels')).toBe(true)
  })
})

describe('an order from the TV', () => {
  it('reads as the dishes and how many', () => {
    const items = [
      { dish: 'a', qty: 2, name: 'Jollof rice' },
      { dish: 'b', qty: 1, name: 'Chapman' },
    ]
    expect(requestLine('room_service', null, items)).toBe('Room service: 2 × Jollof rice, Chapman')
    expect(requestLine('room_service', null, [])).toBe('Room service')
    expect(requestLine('taxi', 'now', null)).toBe('A taxi, as soon as possible')
  })
  it("finds the number to dial by the hotel's own names", () => {
    const dial = [
      { number: '0', label: 'Reception' },
      { number: '2', label: 'House Keeping' },
      { number: '5', label: 'Room service' },
    ]
    expect(dialFor('towels', dial)).toBe('2')
    expect(dialFor('room_service', dial)).toBe('5')
    expect(dialFor('taxi', dial)).toBe('0')
    expect(dialFor('towels', [{ number: '9', label: 'Spa' }])).toBeNull()
  })
})
