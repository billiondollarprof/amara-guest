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

const JOBS: Job[] = [
  'admin',
  'manager',
  'supervisor',
  'front_desk',
  'kitchen',
  'bar',
  'storekeeper',
  'housekeeping',
]

describe('placesFor', () => {
  it('an admin or a manager watches the hotel, with one Admin button for the setting up', () => {
    for (const job of ['admin', 'manager'] as Job[]) {
      const p = as(job)
      expect(p.keys).toEqual(['check-ins', 'in-house', 'gold-list', 'tvs'])
      expect(p.bottom).toEqual(['home', 'requests', 'rooms', 'insights', 'admin'])
      expect(p.menu).toEqual(['history', 'opinions'])
    }
  })

  it('front desk works the desk: Requests is the first big button', () => {
    const p = as('front_desk')
    expect(p.keys).toEqual(['requests', 'check-ins', 'in-house', 'gold-list'])
    expect(p.bottom).toEqual(['home', 'rooms', 'insights'])
    expect(p.menu).toEqual(['menu', 'history', 'opinions', 'details', 'services'])
  })

  it('kitchen and bar: Requests and taking an order on Home, their Menu on the bar', () => {
    for (const job of ['kitchen', 'bar'] as Job[]) {
      expect(as(job)).toEqual({
        keys: ['requests', 'in-house'],
        bottom: ['home', 'menu'],
        menu: [],
      })
    }
  })

  it('housekeeping has Requests and Rooms; the storekeeper has Rooms', () => {
    expect(as('housekeeping')).toEqual({ keys: ['requests'], bottom: ['home', 'rooms'], menu: [] })
    expect(as('storekeeper')).toEqual({ keys: ['rooms'], bottom: ['home'], menu: [] })
  })

  it('a supervisor looks, and sets nothing up; with admin access, as an admin', () => {
    const plain = as('supervisor')
    expect(plain.keys).toEqual(['check-ins', 'in-house', 'gold-list', 'rooms'])
    expect(plain.bottom).toEqual(['home', 'requests', 'insights'])
    expect(plain.menu).toEqual(['opinions', 'details', 'team'])
    expect(as('supervisor', 'hotel', true)).toEqual(as('admin'))
  })

  it('a restaurant has its menu and screens on Home, and no Requests, Insights or Check-Ins', () => {
    expect(as('admin', 'restaurant')).toEqual({
      keys: ['menu', 'screens', 'details', 'services'],
      bottom: ['home', 'admin'],
      menu: ['opinions'],
    })
  })

  it('admin access on any job adds the Admin button and keeps that job’s own screens', () => {
    const kind = 'hotel' as const
    for (const job of ['front_desk', 'kitchen', 'bar', 'housekeeping', 'storekeeper'] as Job[]) {
      const given = accessFromTicks(job, { ...jobTicks(job), admin: true })
      const p = placesFor({ kind, job, ...given })
      expect(p.bottom).toEqual([...as(job).bottom, 'admin'])
      expect(p.keys).toEqual(as(job).keys)
      expect(as(job).bottom).not.toContain('admin')
    }
  })

  it('for every job and every set of ticks: 4 big buttons and 5 on the bar at most, no place twice', () => {
    const yesNo = [false, true]
    for (const kind of ['hotel', 'restaurant'] as const)
      for (const job of JOBS)
        for (const canEdit of yesNo)
          for (const canDesk of yesNo)
            for (const seesGuests of yesNo)
              for (const seesAll of yesNo) {
                const p = placesFor({ kind, job, canEdit, canDesk, seesGuests, seesAll })
                const all = [...p.keys, ...p.bottom, ...p.menu]
                expect(new Set(all).size, `${kind} ${job}: ${all.join(' ')}`).toBe(all.length)
                expect(p.bottom.length).toBeLessThanOrEqual(5)
                expect(p.keys.length).toBeLessThanOrEqual(4)
              }
  })
})
