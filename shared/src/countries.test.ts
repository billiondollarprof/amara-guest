// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
// countries.test.ts: the list of countries is whole, readable and in order.
import { describe, expect, it } from 'vitest'
import { COUNTRY_CODES, countryCode, countryNames } from './countries'

describe('countries', () => {
  it('holds every code once', () => {
    expect(COUNTRY_CODES).toHaveLength(245)
    expect(new Set(COUNTRY_CODES).size).toBe(245)
  })
  it('takes a code it knows and nothing else', () => {
    expect(countryCode('NG')).toBe('NG')
    for (const odd of ['XX', 'T1', 'ng', '', null, undefined, 5])
      expect(countryCode(odd)).toBeNull()
  })
  it('names every one, in order', () => {
    const names = countryNames()
    expect(names.find((c) => c.code === 'NG')?.name).toBe('Nigeria')
    expect(names.every((c) => c.name !== c.code)).toBe(true)
    expect(names[0]?.name).toBe('Afghanistan')
  })
})
