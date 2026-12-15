// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { accessFor, accessFromTicks, jobLine, jobTicks, jobsToGive, mayManage } from './access'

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
  it('whoever set the venue up gives manager and admin; nobody else but the owner', () => {
    expect(jobsToGive('owner')).toContain('admin')
    expect(jobsToGive('admin')).not.toContain('admin')
    expect(jobsToGive('admin', true)).toEqual(expect.arrayContaining(['manager', 'admin']))
    expect(jobsToGive('manager', true)).not.toContain('owner')
    expect(mayManage('admin', true, 'admin')).toBe(false)
    expect(mayManage('admin', true, 'manager')).toBe(false)
    expect(mayManage('admin', true, 'admin', true)).toBe(true)
    expect(mayManage('manager', true, 'owner', true)).toBe(false)
    expect(mayManage('admin', true, 'kitchen')).toBe(true)
  })
  it('admin access manages everyone but the owner; managers only by the owner', () => {
    expect(mayManage('owner', true, 'manager')).toBe(true)
    expect(mayManage('manager', true, 'manager')).toBe(false)
    expect(mayManage('manager', true, 'owner')).toBe(false)
    expect(mayManage('front_desk', true, 'kitchen')).toBe(true)
    expect(mayManage('supervisor', true, 'supervisor')).toBe(true)
    expect(mayManage('supervisor', true, 'manager')).toBe(false)
    expect(mayManage('supervisor', false, 'front_desk')).toBe(false)
    expect(mayManage('front_desk', false, 'kitchen')).toBe(false)
  })
  it('says the job in plain words', () => {
    expect(jobLine('supervisor', true)).toBe('Supervisor, admin access')
    expect(jobLine('front_desk', true)).toBe('Front desk, admin access')
    expect(jobLine('front_desk', false)).toBe('Front desk')
    expect(jobLine('manager', true)).toBe('Manager')
    expect(jobLine('admin', true)).toBe('Admin')
  })
})

describe('the access ticks (OPEN.md 45)', () => {
  it('each job starts with the same ticks as the database gives it', () => {
    expect(jobTicks('front_desk')).toEqual({ desk: true, guests: true, all: false, admin: false })
    expect(jobTicks('supervisor')).toEqual({ desk: false, guests: true, all: true, admin: false })
    expect(jobTicks('kitchen')).toEqual({ desk: false, guests: false, all: false, admin: false })
    expect(jobTicks('manager')).toEqual({ desk: true, guests: true, all: true, admin: true })
    expect(jobTicks('admin')).toEqual({ desk: true, guests: true, all: true, admin: true })
  })
  it('access follows the ticks', () => {
    const none = { desk: false, guests: false, all: false, admin: false }
    expect(accessFromTicks('kitchen', { ...none, desk: true })).toEqual({
      canEdit: false,
      canDesk: true,
      seesGuests: false,
      seesAll: false,
    })
    expect(accessFromTicks('front_desk', { ...none, all: true }).seesGuests).toBe(true)
    expect(accessFromTicks('bar', { ...none, admin: true })).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
    })
  })
  it('the owner and managers always have everything', () => {
    const none = { desk: false, guests: false, all: false, admin: false }
    expect(accessFromTicks('manager', none).canEdit).toBe(true)
    expect(accessFromTicks('owner', none).canDesk).toBe(true)
    expect(accessFromTicks('admin', none)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
    })
  })
})
