// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { billFor, dayIn, daysBetween, nightsFor, nightWords } from './bill'

describe('dayIn', () => {
  it('reads the day on the venue clock, not the server clock', () => {
    // 23:30 in Lagos on the 14th is 22:30 UTC on the 14th.
    expect(dayIn(new Date('2026-12-14T22:30:00Z'), 'Africa/Lagos')).toBe('2026-12-14')
    // 23:30 UTC on the 14th is already the 15th in Lagos.
    expect(dayIn(new Date('2026-12-14T23:30:00Z'), 'Africa/Lagos')).toBe('2026-12-15')
  })
})

describe('daysBetween', () => {
  it('counts whole days, across a month end', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3)
    expect(daysBetween('2026-12-14', '2026-12-14')).toBe(0)
  })
})

describe('nightsFor', () => {
  const now = new Date('2026-12-16T09:00:00Z')
  it('counts to the expected checkout', () => {
    expect(nightsFor('2026-12-14T12:00:00Z', '2026-12-17', now, 'Africa/Lagos')).toEqual({
      nights: 3,
      soFar: false,
    })
  })
  it('counts the nights so far, at least one, with no checkout day', () => {
    expect(nightsFor('2026-12-14T12:00:00Z', null, now, 'Africa/Lagos')).toEqual({
      nights: 2,
      soFar: true,
    })
    expect(nightsFor('2026-12-16T08:00:00Z', null, now, 'Africa/Lagos').nights).toBe(1)
  })
})

describe('billFor', () => {
  it('takes only room payments off the room', () => {
    const bill = billFor(3, 12_000_000, [
      { amount_minor: 12_000_000, purpose: 'room' },
      { amount_minor: 500_000, purpose: 'extra' },
    ])
    expect(bill).toEqual({
      roomMinor: 36_000_000,
      chargesMinor: 0,
      paidRoomMinor: 12_000_000,
      paidExtrasMinor: 500_000,
      collectedMinor: 12_500_000,
      owedMinor: 24_000_000,
    })
  })
  it('never owes less than nothing, and knows when there is no price', () => {
    expect(billFor(1, 100, [{ amount_minor: 500, purpose: 'room' }]).owedMinor).toBe(0)
    expect(billFor(2, null, []).owedMinor).toBeNull()
  })
  it('adds what the guest took to the bill, as the database does', () => {
    // The same numbers as supabase/tests/030_guest_bill.sql.
    const charges = [{ amount_minor: 1_200_000 }]
    expect(billFor(2, 5_000_000, [], charges).owedMinor).toBe(11_200_000)
    const paid = billFor(
      2,
      5_000_000,
      [
        { amount_minor: 10_000_000, purpose: 'room' },
        { amount_minor: 300_000, purpose: 'extra' },
      ],
      charges,
    )
    expect(paid.chargesMinor).toBe(1_200_000)
    expect(paid.owedMinor).toBe(1_200_000)
    // No price a night, but a dinner on the bill: the dinner is owed.
    expect(billFor(1, null, [], charges).owedMinor).toBe(1_200_000)
  })
  it('words the nights', () => {
    expect(nightWords(1)).toBe('1 night')
    expect(nightWords(4)).toBe('4 nights')
  })
})
