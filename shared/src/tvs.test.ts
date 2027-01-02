// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { lettersFromScan, tvLabels } from './tvs'

const HERE = 'https://amaraguest.stellaxafe.com'

describe('lettersFromScan', () => {
  it('reads our own TV code', () => {
    expect(lettersFromScan(`${HERE}/tvs/?code=KMRTXH`, HERE)).toBe('KMRTXH')
    expect(lettersFromScan(` ${HERE}/tvs?code=KMRTXH\n`, HERE)).toBe('KMRTXH')
  })

  it('reads a TV on tv.amaraguest.com, and one on the first address, from the app', () => {
    for (const tv of ['https://app.amaraguest.com', 'https://tv.amaraguest.com', HERE])
      expect(lettersFromScan(`${tv}/tvs/?code=KMRTXH`, 'https://app.amaraguest.com')).toBe('KMRTXH')
    const testing = 'https://amaraguest-testing.stellaxafe.com/tvs/?code=KMRTXH'
    expect(lettersFromScan(testing, 'https://app.amaraguest.com')).toBeNull()
  })

  it('takes nothing from any other code', () => {
    for (const other of [
      '',
      'KMRTXH',
      'https://evil.example/tvs/?code=KMRTXH',
      'https://amaraguest.stellaxafe.com.evil.example/tvs/?code=KMRTXH',
      'http://amaraguest.stellaxafe.com/tvs/?code=KMRTXH',
      `${HERE}/g/?code=KMRTXH`,
      `${HERE}/tvs/?code=KMRTX`,
      `${HERE}/tvs/?code=KMRTXHH`,
      `${HERE}/tvs/?code=<b>1`,
      `${HERE}/tvs/`,
      'javascript:alert(1)',
      'WIFI:S:Guest;T:WPA;P:secret;;',
    ])
      expect(lettersFromScan(other, HERE), other).toBeNull()
  })
})

describe('tvLabels', () => {
  it('names a TV by its name, and by number only where a room has more', () => {
    expect(tvLabels([null])).toEqual(['TV'])
    expect(tvLabels(['Bedroom'])).toEqual(['Bedroom'])
    expect(tvLabels([null, 'Bedroom', undefined])).toEqual(['TV 1', 'Bedroom', 'TV 3'])
  })
})
