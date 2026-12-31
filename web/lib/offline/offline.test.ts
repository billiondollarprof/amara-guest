// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * offline.test.ts: what may be kept on the device, and when a save that waited
 * counts as refused.
 *
 * Why: a list kept that should not be, and a save dropped because the network
 * was bad, are the two mistakes nobody would see.
 */
import { describe, expect, it } from 'vitest'
import { copyName } from './copies'
import { refusalOf } from './waiting'

const DB = 'https://db.test/rest/v1/'

describe('what is kept to read with no network', () => {
  it('keeps the lists staff work from', () => {
    expect(copyName(`${DB}rooms?venue_id=eq.1`, 'GET', undefined)).not.toBe(null)
    expect(copyName(`${DB}rpc/inventory_list`, 'POST', '{"p_place":"bar"}')).not.toBe(null)
  })
  it('never the PIN, the activity log, the team, opinions or removed things', () => {
    for (const path of [
      'rpc/my_pin_state',
      'rpc/check_my_pin',
      'rpc/activity_list',
      'rpc/takings',
      'rpc/team_list',
      'opinions?select=*',
      'dishes?archived_at=not.is.null',
    ])
      expect(copyName(DB + path, path.startsWith('rpc') ? 'POST' : 'GET', '{}')).toBe(null)
  })
  it('never a save', () => {
    expect(copyName(`${DB}rooms`, 'POST', '{}')).toBe(null)
    expect(copyName(`${DB}rooms?id=eq.1`, 'PATCH', '{}')).toBe(null)
    expect(copyName(`${DB}rpc/record_payment`, 'POST', '{}')).toBe(null)
  })
  it('one place, one venue, one copy; a time in the question changes nothing', () => {
    const ask = (body: string) => copyName(`${DB}rpc/inventory_list`, 'POST', body)
    expect(ask('{"p_place":"bar"}')).not.toBe(ask('{"p_place":"store"}'))
    const since = (t: string) => copyName(`${DB}stays?since=gt.2026-12-31T${t}Z`, 'GET', undefined)
    expect(since('08:12:03.123')).toBe(since('08:12:04.999'))
  })
})

describe('was a save refused, or is it only waiting', () => {
  it('waits when nothing answered, or the server or the sign in is the trouble', () => {
    for (const error of [
      { message: 'TypeError: Failed to fetch', code: '' },
      { message: 'AbortError', code: '20' },
      { message: 'JWT expired', code: 'PGRST301' },
      { message: 'Bad gateway' },
      { message: 'too many connections', code: '53300' },
      { message: 'canceling statement', code: '57014' },
      { message: 'deadlock detected', code: '40P01' },
    ])
      expect(refusalOf(error)).toBe(null)
  })
  it('is refused only in the words of the database', () => {
    expect(refusalOf({ message: 'moved', code: '40001' })?.message).toBe('moved')
    expect(refusalOf({ message: 'bad_amount', code: '22023' })?.message).toBe('bad_amount')
    expect(refusalOf({ message: 'This is for another job', code: '42501' })).not.toBe(null)
  })
})
