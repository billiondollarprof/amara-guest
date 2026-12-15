// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { accessFor, jobLine, jobsToGive, mayManage } from './access'

describe('accessFor', () => {
  it('owner and manager have admin access by the job', () => {
    expect(accessFor('owner', false)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
    })
    expect(accessFor('manager', false)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
    })
  })
  it('a plain supervisor sees everything and changes nothing', () => {
    expect(accessFor('supervisor', false)).toEqual({
      canEdit: false,
      canDesk: false,
      seesGuests: true,
      seesAll: true,
    })
  })
  it('a supervisor given admin access can', () => {
    expect(accessFor('supervisor', true)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
    })
  })
  it('front desk works the desk, no set up', () => {
    expect(accessFor('front_desk', false)).toEqual({
      canEdit: false,
      canDesk: true,
      seesGuests: true,
      seesAll: false,
    })
  })
  it('kitchen, bar, storekeeper and housekeeping never see a guest', () => {
    for (const job of ['kitchen', 'bar', 'storekeeper', 'housekeeping'] as const)
      expect(accessFor(job, true)).toEqual({
        canEdit: false,
        canDesk: false,
        seesGuests: false,
        seesAll: false,
      })
  })
})

describe('the team', () => {
  it('nobody gives the owner job; only the owner gives manager', () => {
    expect(jobsToGive('owner')).toContain('manager')
    expect(jobsToGive('owner')).not.toContain('owner')
    expect(jobsToGive('manager')).not.toContain('manager')
    expect(jobsToGive('supervisor')).toHaveLength(6)
  })
  it('admin access manages everyone but the owner; managers only by the owner', () => {
    expect(mayManage('owner', false, 'manager')).toBe(true)
    expect(mayManage('manager', false, 'manager')).toBe(false)
    expect(mayManage('manager', false, 'owner')).toBe(false)
    expect(mayManage('supervisor', true, 'supervisor')).toBe(true)
    expect(mayManage('supervisor', true, 'manager')).toBe(false)
    expect(mayManage('supervisor', false, 'front_desk')).toBe(false)
    expect(mayManage('front_desk', false, 'kitchen')).toBe(false)
  })
  it('says the job in plain words', () => {
    expect(jobLine('supervisor', true)).toBe('Supervisor, admin access')
    expect(jobLine('front_desk', true)).toBe('Front desk')
  })
})
