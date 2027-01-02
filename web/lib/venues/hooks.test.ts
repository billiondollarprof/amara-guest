// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { hookAddress } from './hooks'

describe('hookAddress', () => {
  it('never gives a booking system the address that turns machines away', () => {
    for (const site of ['amaraguest', 'amaraguest-testing'])
      expect(hookAddress(`https://${site}.stellaxafe.com`)).toMatch(
        /^https:\/\/amara-guest(-testing)?\.billiondollarprof\.workers\.dev\/api\/hooks\/bookings$/,
      )
    for (const live of ['https://amaraguest.stellaxafe.com', 'https://app.amaraguest.com'])
      expect(hookAddress(live)).toBe(
        'https://amara-guest.billiondollarprof.workers.dev/api/hooks/bookings',
      )
  })
  it("is this site's own address anywhere else", () => {
    expect(hookAddress('http://localhost:3000')).toBe('http://localhost:3000/api/hooks/bookings')
  })
})
