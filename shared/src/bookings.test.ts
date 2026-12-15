// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { addDays, bookedTonight, dayWords, groupBookings, nightsWords } from './bookings'

const b = (id: string, room: string, arrives: string, leaves: string) => ({
  id,
  room_id: room,
  arrives_on: arrives,
  leaves_on: leaves,
})

describe('booking days', () => {
  it('adds days across a month and a year', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('says the day in words', () => {
    expect(dayWords('2026-12-15', '2026-12-15')).toBe('Today')
    expect(dayWords('2026-12-16', '2026-12-15')).toBe('Tomorrow')
    expect(dayWords('2026-12-14', '2026-12-15')).toBe('Yesterday')
    expect(dayWords('2026-12-17', '2026-12-15')).toBe('Thu 17 Dec')
  })
  it('counts the nights', () => {
    expect(nightsWords('2026-12-15', '2026-12-16')).toBe('1 night')
    expect(nightsWords('2026-12-15', '2026-12-18')).toBe('3 nights')
  })
})

describe('the Bookings list', () => {
  const today = '2026-12-15'
  const list = [
    b('later2', 'r1', '2026-12-20', '2026-12-22'),
    b('due', 'r2', '2026-12-15', '2026-12-17'),
    b('late', 'r3', '2026-12-14', '2026-12-16'),
    b('over', 'r4', '2026-12-13', '2026-12-15'),
    b('later1', 'r1', '2026-12-16', '2026-12-18'),
  ]
  it('puts today and those not yet come first, then the rest by day, and drops the over', () => {
    const { due, later } = groupBookings(list, today)
    expect(due.map((x) => x.id)).toEqual(['late', 'due'])
    expect(later.map((x) => x.id)).toEqual(['later1', 'later2'])
  })
  it('finds the booking that holds a room tonight', () => {
    expect(bookedTonight(list, 'r2', today)?.id).toBe('due')
    expect(bookedTonight(list, 'r1', today)).toBeNull()
    expect(bookedTonight(list, 'r4', today)).toBeNull()
  })
})
