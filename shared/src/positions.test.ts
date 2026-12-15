// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import {
  areaTicks,
  areasFor,
  mayInviteOwner,
  positionLine,
  tidyTitle,
  toggleArea,
} from './positions'

describe('tidyTitle', () => {
  it('trims and squeezes spaces, and empty is none', () => {
    expect(tidyTitle('  Night   Manager ')).toBe('Night Manager')
    expect(tidyTitle('   ')).toBeNull()
  })
})

describe('toggleArea', () => {
  it('whole stands alone, and the others go together', () => {
    expect(toggleArea(['kitchen', 'bar'], 'whole')).toEqual(['whole'])
    expect(toggleArea(['whole'], 'kitchen')).toEqual(['kitchen'])
    expect(toggleArea(['kitchen'], 'bar')).toEqual(['kitchen', 'bar'])
    expect(toggleArea(['kitchen', 'bar'], 'bar')).toEqual(['kitchen'])
  })
  it('the last area cannot be taken off', () => {
    expect(toggleArea(['kitchen'], 'kitchen')).toEqual(['kitchen'])
  })
})

describe('areaTicks', () => {
  it('whole, or none, is a supervisor as before', () => {
    expect(areaTicks(['whole'])).toEqual({ desk: false, guests: true, all: true, admin: false })
    expect(areaTicks([])).toEqual({ desk: false, guests: true, all: true, admin: false })
  })
  it('front desk sees guests; kitchen and bar do not', () => {
    expect(areaTicks(['front_desk']).guests).toBe(true)
    expect(areaTicks(['kitchen', 'bar'])).toEqual({
      desk: false,
      guests: false,
      all: false,
      admin: false,
    })
  })
})

describe('areasFor', () => {
  it('a restaurant has no front desk or housekeeping', () => {
    expect(areasFor('restaurant')).not.toContain('front_desk')
    expect(areasFor('restaurant')).not.toContain('housekeeping')
    expect(areasFor('hotel')).toHaveLength(7)
  })
})

describe('positionLine', () => {
  it('a manager reads as their title, or Manager', () => {
    expect(
      positionLine({ role: 'manager', admin_access: true, title: 'Night Manager' }, 'hotel'),
    ).toBe('Night Manager')
    expect(positionLine({ role: 'manager', admin_access: true }, 'hotel')).toBe('Manager')
  })
  it('a supervisor reads with their areas', () => {
    expect(
      positionLine({ role: 'supervisor', admin_access: false, areas: ['kitchen', 'bar'] }, 'hotel'),
    ).toBe('Supervisor, Kitchen and Bar')
    expect(
      positionLine(
        { role: 'supervisor', admin_access: true, areas: ['front_desk', 'kitchen', 'bar'] },
        'hotel',
      ),
    ).toBe('Supervisor, Front desk, Kitchen and Bar, admin access')
    expect(positionLine({ role: 'supervisor', admin_access: false, areas: [] }, 'restaurant')).toBe(
      'Supervisor, whole restaurant',
    )
  })
})

describe('mayInviteOwner', () => {
  it('only with admin access, no owner on the team, and none invited', () => {
    expect(mayInviteOwner(true, [{ role: 'admin', removed_at: null }], [])).toBe(true)
    expect(mayInviteOwner(false, [{ role: 'admin', removed_at: null }], [])).toBe(false)
    expect(mayInviteOwner(true, [{ role: 'owner', removed_at: null }], [])).toBe(false)
    expect(mayInviteOwner(true, [{ role: 'owner', removed_at: '2026-12-01' }], [])).toBe(true)
    expect(mayInviteOwner(true, [], [{ role: 'owner' }])).toBe(false)
  })
})
