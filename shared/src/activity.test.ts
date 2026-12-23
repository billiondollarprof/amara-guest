// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
// activity.test.ts: every code the database logs has plain words, and the
// words name the right things. Must never be loosened to let a code through.
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { activityActor, activityWords, knownAction, type ActivityLine } from './activity'

const line = (action: string, more: Partial<ActivityLine> = {}): ActivityLine => ({
  id: 1,
  at: '2026-12-23T10:00:00Z',
  actor_id: 'u1',
  actor: 'Ada Obi',
  action,
  detail: null,
  room: null,
  about: null,
  own: false,
  amount_minor: null,
  ...more,
})

// Every code written into the log by any migration.
const folder = new URL('../../supabase/migrations/', import.meta.url)
const codes = new Set<string>()
for (const file of readdirSync(folder)) {
  const sql = readFileSync(new URL(file, folder), 'utf8')
  for (const insert of sql.matchAll(
    /insert into public\.activity_log\s*\(([^)]*)\)([\s\S]*?)(?:;|from public)/g,
  ))
    // Table names (rooms, payments) are written beside the codes.
    for (const word of insert[2]!.matchAll(/'([a-z]+(?:_[a-z]+)+)'/g))
      if (
        !sql.includes(`public.${word[1]}`) &&
        !/^(venue|concierge|room|stay|service)_(members|invites|photos|hook_keys|requests|types|charges)$/.test(
          word[1]!,
        )
      )
        codes.add(word[1]!)
}

describe('the activity log in words', () => {
  it('has words for every code the database writes', () => {
    expect(codes.size).toBeGreaterThan(55)
    expect([...codes].filter((c) => !knownAction(c))).toEqual([])
  })
  it('never shows a code, a gap or a pair of brackets', () => {
    for (const code of codes) {
      const words = activityWords(line(code))
      expect(words).not.toMatch(/[_{}]|undefined|null| {2}/)
      expect(words).toMatch(/^[A-Z]/)
    }
  })
  it('names the room, and a place with its own name as it is', () => {
    expect(activityWords(line('checked_in', { room: '12' }))).toBe('Checked in a guest, Room 12')
    expect(activityWords(line('tv_paired', { room: 'Terrace' }))).toBe('Connected a TV, Terrace')
    expect(activityWords(line('room_added', { room: 'Bar' }), 'restaurant')).toBe(
      'Added a screen, Bar',
    )
  })
  it('says how much, for a payment and for something on a bill', () => {
    const more = { amount_minor: 500000, room: '12' }
    expect(activityWords(line('payment_recorded', more))).toBe('Took a payment of ₦5,000, Room 12')
    expect(activityWords(line('payment_deleted', { amount_minor: 500000 }))).toBe(
      'Deleted a payment of ₦5,000 removed 30 days ago',
    )
    expect(activityWords(line('charge_added', more))).toBe('Added to a bill: ₦5,000, Room 12')
  })
  it('says who took admin access off whom, and an own switch', () => {
    expect(activityWords(line('admin_taken', { about: 'Bola Ade' }))).toBe(
      'Took admin off Bola Ade',
    )
    expect(activityWords(line('job_changed', { about: 'Bola Ade', detail: 'bar' }))).toBe(
      'Moved Bola Ade to bar',
    )
    expect(
      activityWords(line('job_changed', { about: 'Ada Obi', detail: 'front_desk', own: true })),
    ).toBe('Switched to front desk')
    expect(activityWords(line('dish_added', { about: 'Rice $& stew' }))).toBe(
      'Added Rice $& stew to the menu',
    )
  })
  it('says who, when it was not staff', () => {
    expect(activityActor(line('checked_in'))).toBe('Ada Obi')
    expect(activityActor(line('concierge_asked', { actor: null }))).toBe('A guest')
    expect(activityActor(line('booking_made', { actor: null }))).toBe('Booking system')
    expect(activityActor(line('payment_deleted', { actor: null }))).toBe('Amara, by itself')
  })
})
