// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { accessFor } from './access'

describe('accessFor', () => {
  it('owner and manager have admin access by the job', () => {
    expect(accessFor('owner', false)).toEqual({ canEdit: true, canDesk: true, seesGuests: true })
    expect(accessFor('manager', false)).toEqual({ canEdit: true, canDesk: true, seesGuests: true })
  })
  it('a plain supervisor sees everything and changes nothing', () => {
    expect(accessFor('supervisor', false)).toEqual({
      canEdit: false,
      canDesk: false,
      seesGuests: true,
    })
  })
  it('a supervisor given admin access can', () => {
    expect(accessFor('supervisor', true)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
    })
  })
  it('front desk works the desk, no set up', () => {
    expect(accessFor('front_desk', false)).toEqual({
      canEdit: false,
      canDesk: true,
      seesGuests: true,
    })
  })
  it('kitchen, bar, storekeeper and housekeeping never see a guest', () => {
    for (const job of ['kitchen', 'bar', 'storekeeper', 'housekeeping'] as const)
      expect(accessFor(job, true)).toEqual({ canEdit: false, canDesk: false, seesGuests: false })
  })
})
