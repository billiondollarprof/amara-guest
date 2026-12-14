// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/meals.ts: breakfast, lunch and dinner times, and who sets them.
 *
 * The rule (Anthony, 2026-12-14, docs/state/OPEN.md request 28):
 *   - A time the admin (owner, manager, supervisor) sets in Details is the
 *     standard. Everybody sees it; front desk cannot change it.
 *   - A meal the admin has not set is typed by the front desk at check in.
 *     This device remembers the last times typed, so next time they are
 *     already there. It is a memory on this device, not a standard.
 *
 * Why here: Details and Check-Ins both need the same list and the same
 * memory, so it lives in one place.
 *
 * Never: send a time for a meal the admin set (the TV shows the admin's
 * anyway); treat the device memory as the venue's own setting.
 */
import type { Venue } from './data'

// ===== 1. The meals ==========================================================
export type MealName = 'breakfast' | 'lunch' | 'dinner'
export type MealTime = { from: string; to: string }
export type MealTimes = Partial<Record<MealName, MealTime>>

export const MEALS: {
  key: MealName
  label: string
  // The usual hours, each picked with one tap.
  usual: MealTime[]
  // Dinner may end after midnight, so its end may come "before" its start.
  pastMidnight: boolean
}[] = [
  {
    key: 'breakfast',
    label: 'Breakfast',
    usual: [
      { from: '06:30', to: '10:30' },
      { from: '07:00', to: '10:00' },
      { from: '07:00', to: '11:00' },
    ],
    pastMidnight: false,
  },
  {
    key: 'lunch',
    label: 'Lunch',
    usual: [
      { from: '12:00', to: '15:00' },
      { from: '12:30', to: '15:30' },
      { from: '13:00', to: '16:00' },
    ],
    pastMidnight: false,
  },
  {
    key: 'dinner',
    label: 'Dinner',
    usual: [
      { from: '18:00', to: '22:00' },
      { from: '19:00', to: '22:30' },
      { from: '19:00', to: '23:00' },
    ],
    pastMidnight: true,
  },
]

// "07:00 to 10:00", the words on a one tap choice and a locked meal.
export const rangeWords = (t: MealTime) => `${t.from} to ${t.to}`

const HHMM = /^([01][0-9]|2[0-3]):[0-5][0-9]$/

// "07:00:00" from the database reads as "07:00".
export const hhmm = (t: string | null | undefined) => (t ? t.slice(0, 5) : '')

// ===== 2. What the admin set =================================================
export function adminMeal(venue: Venue, key: MealName): MealTime | null {
  const from = hhmm(venue[`${key}_from`])
  const to = hhmm(venue[`${key}_to`])
  return from || to ? { from, to } : null
}

// The meals the front desk types, because the admin has not set them.
export function openMeals(venue: Venue) {
  if (venue.kind !== 'hotel') return []
  return MEALS.filter((m) => adminMeal(venue, m.key) === null)
}

// ===== 3. Checking what was typed ============================================
// Returns a sentence for the screen, or null when the times are fine. A meal
// is either both times or neither.
export function mealProblem(label: string, t: MealTime, pastMidnight: boolean): string | null {
  if (!t.from && !t.to) return null
  if (!t.from || !t.to) return `${label}: please give when it starts and when it ends.`
  if (!HHMM.test(t.from) || !HHMM.test(t.to)) return `${label}: please pick the times again.`
  if (t.from === t.to) return `${label} should end after it starts.`
  if (!pastMidnight && t.to < t.from) return `${label} should end after it starts.`
  return null
}

// ===== 4. This device's memory ===============================================
const memoryKey = (venueId: string) => `amara-guest-meal-times-${venueId}`

export function rememberedMeals(venueId: string): MealTimes {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(memoryKey(venueId)) ?? '{}')
    const out: MealTimes = {}
    for (const m of MEALS) {
      const t = (raw as Record<string, Partial<MealTime> | undefined>)?.[m.key]
      if (
        t &&
        typeof t.from === 'string' &&
        typeof t.to === 'string' &&
        HHMM.test(t.from) &&
        HHMM.test(t.to)
      )
        out[m.key] = { from: t.from, to: t.to }
    }
    return out
  } catch {
    return {}
  }
}

export function rememberMeals(venueId: string, times: MealTimes) {
  try {
    localStorage.setItem(memoryKey(venueId), JSON.stringify(times))
  } catch {
    // A full or blocked storage only means the times are typed again.
  }
}

// Only whole meals the admin has not set, ready for check in.
export function mealsToSend(venue: Venue, typed: MealTimes): MealTimes {
  const out: MealTimes = {}
  for (const m of openMeals(venue)) {
    const t = typed[m.key]
    if (t && HHMM.test(t.from) && HHMM.test(t.to)) out[m.key] = t
  }
  return out
}
