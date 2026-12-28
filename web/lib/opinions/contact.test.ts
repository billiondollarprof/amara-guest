// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { contactMessage, whatsappLink } from './contact'

describe('reaching a guest from their opinion', () => {
  it('says sorry only to an unhappy guest', () => {
    for (const mood of [1, 2] as const)
      expect(contactMessage('The Palm Court', 'Ada Test', mood)).toMatch(/sorry/)
    for (const mood of [3, 4, 5] as const)
      expect(contactMessage('The Palm Court', 'Ada Test', mood)).not.toMatch(/sorry/)
    expect(contactMessage('The Palm Court', ' Ada Test ', 1)).toContain(
      'Good day Ada Test, this is The Palm Court.',
    )
  })
  it('keeps every sign in a name inside the message', () => {
    const link = whatsappLink('+2348030000001', 'Tom & Jo #1 🌍?')
    expect(link.startsWith('https://wa.me/2348030000001?text=')).toBe(true)
    expect(new URL(link).searchParams.get('text')).toBe('Tom & Jo #1 🌍?')
  })
})
