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
    canPair: a.canPair,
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
      expect(p.bottom).toEqual(['home', 'requests', 'rooms', 'admin'])
      expect(p.menu).toEqual(['history', 'opinions'])
    }
  })

  it('front desk works the desk: Requests is the first big button', () => {
    const p = as('front_desk')
    expect(p.keys).toEqual(['requests', 'check-ins', 'in-house', 'gold-list'])
    expect(p.bottom).toEqual(['home', 'rooms', 'menu', 'history'])
    expect(p.menu).toEqual(['opinions', 'details', 'services', 'tvs'])
  })

  it('kitchen: Requests, taking an order, its Menu, and Lock', () => {
    expect(as('kitchen')).toEqual({
      keys: ['requests', 'in-house', 'menu', 'lock'],
      bottom: ['home', 'menu', 'requests', 'in-house'],
      menu: [],
    })
  })

  it('bar: the same, with Inventory on Home and on the bar', () => {
    expect(as('bar')).toEqual({
      keys: ['requests', 'in-house', 'inventory', 'menu'],
      bottom: ['home', 'menu', 'requests', 'in-house', 'inventory'],
      menu: [],
    })
  })

  it('housekeeping and the storekeeper: 4 big buttons and 4 on the bar', () => {
    expect(as('housekeeping')).toEqual({
      keys: ['requests', 'rooms', 'menu', 'lock'],
      bottom: ['home', 'rooms', 'requests', 'menu'],
      menu: [],
    })
    expect(as('storekeeper')).toEqual({
      keys: ['inventory', 'rooms', 'menu', 'requests'],
      bottom: ['home', 'inventory', 'rooms', 'menu'],
      menu: [],
    })
  })

  it('housekeeping given Pair TVs gets it on Home, in the place of Lock', () => {
    const given = accessFromTicks('housekeeping', { ...jobTicks('housekeeping'), pair: true })
    const p = placesFor({ kind: 'hotel', job: 'housekeeping', ...given })
    expect(p.keys).toEqual(['requests', 'rooms', 'menu', 'tvs'])
    expect(p.bottom).toEqual(as('housekeeping').bottom)
  })

  it('restaurant staff without admin access have 4 too', () => {
    expect(as('kitchen', 'restaurant').keys).toEqual(['menu', 'screens', 'details', 'lock'])
  })

  it('a supervisor looks, and sets nothing up; with admin access, as an admin', () => {
    const plain = as('supervisor')
    expect(plain.keys).toEqual(['check-ins', 'in-house', 'gold-list', 'rooms'])
    expect(plain.bottom).toEqual(['home', 'requests', 'opinions', 'team'])
    expect(plain.menu).toEqual(['details'])
    expect(as('supervisor', 'hotel', true)).toEqual(as('admin'))
  })

  it('a restaurant has its menu and screens on Home, and no Requests or Check-Ins', () => {
    expect(as('admin', 'restaurant')).toEqual({
      keys: ['menu', 'screens', 'details', 'services'],
      bottom: ['home', 'opinions', 'menu', 'admin'],
      menu: [],
    })
  })

  it('admin access on any job adds the Admin button and keeps that job’s own screens', () => {
    const kind = 'hotel' as const
    for (const job of ['front_desk', 'kitchen', 'bar', 'housekeeping', 'storekeeper'] as Job[]) {
      const given = accessFromTicks(job, { ...jobTicks(job), admin: true })
      const p = placesFor({ kind, job, ...given })
      expect(p.bottom[0]).toBe('home')
      expect(p.bottom.at(-1)).toBe('admin')
      expect(p.keys).toEqual(as(job).keys)
      expect(as(job).bottom).not.toContain('admin')
    }
  })

  it('for every job and every set of ticks: 4 big buttons, 4 or 5 on the bar', () => {
    const yesNo = [false, true]
    for (const kind of ['hotel', 'restaurant'] as const)
      for (const job of JOBS)
        for (const canEdit of yesNo)
          for (const canDesk of yesNo)
            for (const seesGuests of yesNo)
              for (const seesAll of yesNo) {
                for (const canPair of yesNo) {
                  const p = placesFor({ kind, job, canEdit, canDesk, seesGuests, seesAll, canPair })
                  // Whoever may pair finds it; nobody else sees it.
                  const tvs = [...p.keys, ...p.menu].includes('tvs')
                  if (!canEdit) expect(tvs, `${kind} ${job}: pairing`).toBe(canPair)
                  expect(p.bottom).not.toContain('tvs')
                  const said = `${kind} ${job}: ${p.keys} | ${p.bottom} | ${p.menu}`
                  const once = (list: string[]) => new Set(list).size === list.length
                  expect(p.bottom.length, said).toBeGreaterThanOrEqual(4)
                  expect(p.bottom.length, said).toBeLessThanOrEqual(5)
                  expect(once([...p.bottom, ...p.menu]), said).toBe(true)
                  expect(once([...p.keys, ...p.menu]), said).toBe(true)
                  if (kind === 'hotel' && (job === 'kitchen' || job === 'bar') && !canEdit)
                    expect(p.bottom, said).toContain('menu')
                  // Two buttons that open the same screen never sit together.
                  const rooms = p.bottom.filter((x) => ['rooms', 'tvs', 'screens'].includes(x))
                  expect(rooms.length, said).toBeLessThanOrEqual(1)
                }
              }
  })
})
