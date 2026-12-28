// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * net.test.ts: what a weak network may and may not do.
 *
 * Why: a list taken off the screen, or a payment sent twice, are the two
 * things that must never come of a dropped connection.
 *
 * Never: call a real address; fetch is stood in.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { shownAfter, type TvState } from '../app/tv/link'
import { isRead, NO_CONNECTION, noConnection, steadyFetch, worthSaying } from './net'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('was it the connection', () => {
  it('knows Chrome, an iPhone and Firefox', () => {
    for (const words of [
      'Failed to fetch',
      'TypeError: Load failed',
      'NetworkError when attempting to fetch resource.',
      'The network connection was lost.',
      'The request timed out.',
    ])
      expect(noConnection(words)).toBe(true)
  })
  it('is not fooled by a real refusal', () => {
    for (const words of ['stay_closed', 'permission denied for table stays', '', null])
      expect(noConnection(words)).toBe(false)
  })
  it('keeps quiet only for a lost connection over a list already there', () => {
    expect(worthSaying(NO_CONNECTION, true)).toBe(null)
    expect(worthSaying(NO_CONNECTION, false)).toBe(NO_CONNECTION)
    expect(worthSaying('Only admin access can do this.', true)).toBe(
      'Only admin access can do this.',
    )
  })
})

describe('asking again', () => {
  const rpc = (name: string) => `https://db.test/rest/v1/rpc/${name}`
  it('asks a read three times, then gives up', async () => {
    vi.useFakeTimers()
    const fetch = vi.fn().mockRejectedValue(new TypeError('Load failed'))
    vi.stubGlobal('fetch', fetch)
    const asked = expect(steadyFetch('https://db.test/rest/v1/rooms')).rejects.toThrow(
      'Load failed',
    )
    await vi.runAllTimersAsync()
    await asked
    expect(fetch).toHaveBeenCalledTimes(3)
  })
  it('sends a payment, a check in or an order once only', async () => {
    const fetch = vi.fn().mockRejectedValue(new TypeError('Load failed'))
    vi.stubGlobal('fetch', fetch)
    const names = ['record_payment', 'check_in', 'check_out', 'add_charge', 'pair_tv']
    for (const name of names)
      await expect(steadyFetch(rpc(name), { method: 'POST' })).rejects.toThrow()
    expect(fetch).toHaveBeenCalledTimes(names.length)
    expect(isRead('https://db.test/rest/v1/rooms', 'PATCH')).toBe(false)
  })
})

describe('the TV on a weak network', () => {
  const offline: TvState = { kind: 'offline', retryIn: 15 }
  const code: TvState = { kind: 'code', code: 'KMRTXH', expiresAt: '2099-01-01T00:00:00Z' }
  const paired: TvState = { kind: 'paired', venue: 'V', room: '1', roomName: null, welcome: null }
  it('keeps the room or the code on the screen', () => {
    expect(shownAfter(paired, offline)).toBe(paired)
    expect(shownAfter(code, offline)).toBe(code)
  })
  it('says connecting only with nothing to show, and takes every real answer', () => {
    expect(shownAfter({ kind: 'starting' }, offline)).toBe(offline)
    expect(shownAfter(offline, paired)).toBe(paired)
    expect(shownAfter(code, paired)).toBe(paired)
    expect(shownAfter(paired, code)).toBe(code)
  })
})
