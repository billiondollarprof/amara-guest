// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { cleanEmail, digitsOnly, safeReturn, signInStatus, type SignInFacts } from './sign-in'

const MIN = 60 * 1000
const base: SignInFacts = {
  hasSession: true,
  pinState: 'set',
  lastUse: 1_000_000_000,
  now: 1_000_000_000 + MIN,
  unlockedInThisTab: true,
  lockAfterMs: 15 * MIN,
  expireAfterMs: 24 * 60 * MIN,
}

describe('signInStatus', () => {
  it('no session means sign in', () => {
    expect(signInStatus({ ...base, hasSession: false })).toBe('signed-out')
  })
  it('in use and unlocked means ready', () => {
    expect(signInStatus(base)).toBe('ready')
  })
  it('locks after 15 minutes without use', () => {
    expect(signInStatus({ ...base, now: base.lastUse + 15 * MIN })).toBe('ready')
    expect(signInStatus({ ...base, now: base.lastUse + 15 * MIN + 1 })).toBe('locked')
  })
  it('a new tab asks for the PIN', () => {
    expect(signInStatus({ ...base, unlockedInThisTab: false })).toBe('locked')
  })
  it('signs out after 24 hours without use, whatever the PIN', () => {
    const now = base.lastUse + 24 * 60 * MIN + 1
    expect(signInStatus({ ...base, now })).toBe('expired')
    expect(signInStatus({ ...base, now, pinState: 'none' })).toBe('expired')
  })
  it('a first sign in is not expired, and asks for a PIN', () => {
    expect(signInStatus({ ...base, lastUse: 0, pinState: 'none' })).toBe('needs-pin')
  })
  it('a first sign in with a PIN already chosen elsewhere asks for it', () => {
    expect(signInStatus({ ...base, lastUse: 0 })).toBe('locked')
  })
  it('a locked PIN needs an email code', () => {
    expect(signInStatus({ ...base, pinState: 'locked' })).toBe('confirm-email')
  })
})

describe('cleanEmail', () => {
  it('tidies spaces and capitals', () => {
    expect(cleanEmail('  Desk@Hotel.NG ')).toBe('desk@hotel.ng')
  })
  it('refuses what cannot be an email', () => {
    for (const bad of [
      '',
      'desk',
      'desk@',
      '@hotel.ng',
      'desk@hotel',
      'a b@hotel.ng',
      'desk@hotel.n',
    ])
      expect(cleanEmail(bad)).toBeNull()
    expect(cleanEmail('a'.repeat(250) + '@x.ng')).toBeNull()
  })
})

describe('digitsOnly', () => {
  it('keeps digits only, up to the length', () => {
    expect(digitsOnly('12 3-4a56789', 6)).toBe('123456')
    expect(digitsOnly('١٢٣٤', 4)).toBe('')
  })
})

describe('safeReturn', () => {
  it('keeps a screen on this site', () => {
    expect(safeReturn('/check-ins/')).toBe('/check-ins/')
    expect(safeReturn('/in-house/?q=Ada')).toBe('/in-house/?q=Ada')
  })
  it('refuses anything that could leave the site, and the sign in page', () => {
    for (const bad of [
      null,
      '',
      'https://evil.example/',
      '//evil.example/',
      '/\\evil.example',
      'check-ins',
      '/sign-in/',
    ])
      expect(safeReturn(bad)).toBeNull()
  })
})
