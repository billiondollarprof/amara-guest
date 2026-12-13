// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { cleanRoomNumber, compareRooms, placeWord, roomRange } from './rooms'

describe('roomRange', () => {
  it('makes a run of rooms', () => {
    expect(roomRange('101', '104')).toEqual(['101', '102', '103', '104'])
    expect(roomRange(' 7 ', '7')).toEqual(['7'])
  })
  it('keeps leading zeros when both ends are the same width', () => {
    expect(roomRange('008', '011')).toEqual(['008', '009', '010', '011'])
    expect(roomRange('8', '11')).toEqual(['8', '9', '10', '11'])
  })
  it('refuses what cannot be a run, in plain words', () => {
    expect(roomRange('A1', 'A9')).toMatch(/numbers only/)
    expect(roomRange('', '5')).toMatch(/numbers only/)
    expect(roomRange('120', '101')).toMatch(/after the first/)
    expect(roomRange('1', '301')).toMatch(/Up to 300/)
    expect(roomRange('1', '300')).toHaveLength(300)
  })
})

describe('cleanRoomNumber', () => {
  it('tidies spaces and refuses empty or long', () => {
    expect(cleanRoomNumber('  Garden   Suite ')).toBe('Garden Suite')
    expect(cleanRoomNumber('   ')).toBeNull()
    expect(cleanRoomNumber('x'.repeat(41))).toBeNull()
  })
})

describe('compareRooms', () => {
  it('sorts like a corridor', () => {
    const rooms = ['10', 'Suite 10', '9', 'Suite 2', '101']
    expect([...rooms].sort(compareRooms)).toEqual(['9', '10', '101', 'Suite 2', 'Suite 10'])
  })
})

describe('placeWord', () => {
  it('rooms for hotels, screens for restaurants', () => {
    expect(placeWord('hotel')).toBe('rooms')
    expect(placeWord('restaurant', false)).toBe('screen')
  })
})
