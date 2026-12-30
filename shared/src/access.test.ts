// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import {
  accessFor,
  accessFromTicks,
  jobLine,
  jobTicks,
  jobsForMe,
  jobsToGive,
  mayManage,
} from './access'

describe('accessFor', () => {
  it('admin and manager have admin access by the job', () => {
    expect(accessFor('admin', false)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
      canPair: true,
    })
    expect(accessFor('manager', false)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
      canPair: true,
    })
  })
  it('a plain supervisor sees everything and changes nothing', () => {
    expect(accessFor('supervisor', false)).toEqual({
      canEdit: false,
      canDesk: false,
      seesGuests: true,
      seesAll: true,
      canPair: false,
    })
  })
  it('a supervisor given admin access can', () => {
    expect(accessFor('supervisor', true)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
      canPair: true,
    })
  })
  it('front desk works the desk, no set up', () => {
    expect(accessFor('front_desk', false)).toEqual({
      canEdit: false,
      canDesk: true,
      seesGuests: true,
      seesAll: false,
      canPair: true,
    })
  })
  it('kitchen, bar, storekeeper and housekeeping never see a guest', () => {
    for (const job of ['kitchen', 'bar', 'storekeeper', 'housekeeping'] as const)
      expect(accessFor(job, true)).toEqual({
        canEdit: false,
        canDesk: false,
        seesGuests: false,
        seesAll: false,
        canPair: false,
      })
  })
})

describe('the team', () => {
  it('there is no owner job; an admin gives manager and admin, a manager does not', () => {
    expect(jobsToGive('admin')).toContain('manager')
    expect(jobsToGive('admin')).not.toContain('owner' as never)
    expect(jobsToGive('manager')).not.toContain('manager')
    expect(jobsToGive('supervisor')).toHaveLength(6)
  })
  it('an admin, or whoever set the venue up, gives manager and admin; nobody else does', () => {
    expect(jobsToGive('admin')).toContain('admin')
    expect(jobsToGive('manager')).not.toContain('admin')
    expect(jobsToGive('manager', true)).toEqual(expect.arrayContaining(['manager', 'admin']))
    expect(mayManage('admin', true, 'admin')).toBe(true)
    expect(mayManage('admin', true, 'manager')).toBe(true)
    expect(mayManage('manager', true, 'admin')).toBe(false)
    expect(mayManage('manager', true, 'admin', true)).toBe(true)
    expect(mayManage('admin', true, 'kitchen')).toBe(true)
  })
  it('admin access manages everyone; managers and admins only by an admin', () => {
    expect(mayManage('admin', true, 'manager')).toBe(true)
    expect(mayManage('manager', true, 'manager')).toBe(false)
    expect(mayManage('front_desk', true, 'kitchen')).toBe(true)
    expect(mayManage('supervisor', true, 'supervisor')).toBe(true)
    expect(mayManage('supervisor', true, 'manager')).toBe(false)
    expect(mayManage('supervisor', false, 'front_desk')).toBe(false)
    expect(mayManage('front_desk', false, 'kitchen')).toBe(false)
  })
  it('your own jobs: any you may give, your own, and the one you came from', () => {
    expect(jobsForMe('manager', false, null)).toContain('manager')
    expect(jobsForMe('manager', false, null)).not.toContain('admin')
    expect(jobsForMe('bar', false, 'manager')).toContain('manager')
    expect(jobsForMe('bar', false, null)).not.toContain('manager')
    expect(jobsForMe('front_desk', true, 'admin')).toContain('admin')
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
    expect(jobTicks('front_desk')).toEqual({
      desk: true,
      guests: true,
      all: false,
      pair: true,
      admin: false,
    })
    expect(jobTicks('supervisor')).toEqual({
      desk: false,
      guests: true,
      all: true,
      pair: false,
      admin: false,
    })
    expect(jobTicks('kitchen')).toEqual({
      desk: false,
      guests: false,
      all: false,
      pair: false,
      admin: false,
    })
    expect(jobTicks('manager')).toEqual({
      desk: true,
      guests: true,
      all: true,
      pair: true,
      admin: true,
    })
    expect(jobTicks('admin')).toEqual({
      desk: true,
      guests: true,
      all: true,
      pair: true,
      admin: true,
    })
  })
  it('access follows the ticks', () => {
    const none = { desk: false, guests: false, all: false, pair: false, admin: false }
    expect(accessFromTicks('kitchen', { ...none, desk: true })).toEqual({
      canEdit: false,
      canDesk: true,
      seesGuests: false,
      seesAll: false,
      canPair: false,
    })
    expect(accessFromTicks('front_desk', { ...none, all: true }).seesGuests).toBe(true)
    expect(accessFromTicks('bar', { ...none, admin: true })).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
      canPair: true,
    })
  })
  it('Pair TVs gives pairing and nothing else', () => {
    const none = { desk: false, guests: false, all: false, pair: false, admin: false }
    expect(accessFromTicks('housekeeping', { ...none, pair: true })).toEqual({
      canEdit: false,
      canDesk: false,
      seesGuests: false,
      seesAll: false,
      canPair: true,
    })
  })
  it('admins and managers always have everything', () => {
    const none = { desk: false, guests: false, all: false, pair: false, admin: false }
    expect(accessFromTicks('manager', none).canEdit).toBe(true)
    expect(accessFromTicks('admin', none).canDesk).toBe(true)
    expect(accessFromTicks('admin', none)).toEqual({
      canEdit: true,
      canDesk: true,
      seesGuests: true,
      seesAll: true,
      canPair: true,
    })
  })
})
