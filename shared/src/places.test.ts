// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { accessFor, accessFromTicks, jobTicks } from './access'
import type { Job } from './access'
import { placesFor } from './places'

function as(job: Job, kind: 'hotel' | 'restaurant' = 'hotel', adminAccess = false) {
  const a = accessFor(job, adminAccess)
  return placesFor({
    kind,
    job,
    canEdit: a.canEdit,
    canDesk: a.canDesk,
    seesGuests: a.seesGuests,
    seesAll: a.seesAll,
  })
}

describe('placesFor', () => {
  it('an admin or a manager gets the whole hotel, and one Admin button for all the setting up', () => {
    for (const job of ['admin', 'manager'] as Job[]) {
      const p = as(job)
      expect(p.bottom).toEqual(['home', 'check-ins', 'in-house', 'rooms', 'gold-list', 'admin'])
      expect(p.menu).toEqual(['requests', 'history', 'opinions'])
    }
  })

  it('front desk works the desk: no Team, Removed or Automations; Requests is a main button', () => {
    const p = as('front_desk')
    expect(p.bottom).toEqual(['home', 'check-ins', 'in-house', 'rooms', 'gold-list'])
    expect(p.menu).toEqual(['menu', 'history', 'opinions', 'details', 'services'])
  })

  it('kitchen and bar have Requests, In house and their Menu along the bottom, and little behind the icon', () => {
    for (const job of ['kitchen', 'bar'] as Job[]) {
      const p = as(job)
      expect(p.bottom).toEqual(['home', 'requests', 'in-house', 'menu'])
      expect(p.menu).toEqual([])
    }
  })

  it('housekeeping has Requests and Rooms; nothing behind the icon', () => {
    const p = as('housekeeping')
    expect(p.bottom).toEqual(['home', 'requests', 'rooms'])
    expect(p.menu).toEqual([])
  })

  it('storekeeper has Home and Rooms only (the Inventory Tracker comes later)', () => {
    const p = as('storekeeper')
    expect(p.bottom).toEqual(['home', 'rooms'])
    expect(p.menu).toEqual([])
  })

  it('a supervisor looks: Requests, Details to read and Team behind the icon, nothing that sets up; with admin access, everything', () => {
    const plain = as('supervisor')
    expect(plain.bottom).toEqual(['home', 'check-ins', 'in-house', 'rooms', 'gold-list'])
    expect(plain.menu).toEqual(['requests', 'opinions', 'details', 'team'])
    const given = as('supervisor', 'hotel', true)
    expect(given.bottom).toContain('admin')
    expect(given.menu).toEqual(['requests', 'history', 'opinions'])
  })

  it('a restaurant has Menu and Screens, and no Requests, History or Check-Ins', () => {
    const p = as('admin', 'restaurant')
    expect(p.bottom).toEqual(['home', 'menu', 'screens', 'admin'])
    expect(p.menu).toEqual(['opinions'])
  })

  it('admin access on any job adds the Admin button and keeps that job’s own screens', () => {
    const kind = 'hotel' as const
    for (const job of ['front_desk', 'kitchen', 'bar', 'housekeeping', 'storekeeper'] as Job[]) {
      const given = accessFromTicks(job, { ...jobTicks(job), admin: true })
      expect(placesFor({ kind, job, ...given }).bottom).toEqual([...as(job).bottom, 'admin'])
      expect(as(job).bottom).not.toContain('admin')
    }
  })

  it('nobody is offered a place twice', () => {
    for (const job of [
      'admin',
      'manager',
      'supervisor',
      'front_desk',
      'kitchen',
      'bar',
      'storekeeper',
      'housekeeping',
    ] as Job[]) {
      const p = as(job)
      const all = [...p.bottom, ...p.menu]
      expect(new Set(all).size).toBe(all.length)
    }
  })
})
