// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * rooms.ts: the rules for room numbers that the screens share.
 *
 * Why: adding "101 to 120" in one go is how a hotel sets up in a minute,
 * and the rules (same width, at most 300 at once, tidy text) are tested
 * here on their own (rooms.test.ts).
 *
 * Never: decide who may add rooms. The database does.
 */

export const MAX_ROOMS_AT_ONCE = 300

// A run of room numbers: "101" to "120" gives 101, 102 ... 120. "009" to
// "012" keeps the zeros. Returns a reason in plain words when it cannot.
export function roomRange(fromTyped: string, toTyped: string): string[] | string {
  const from = fromTyped.trim()
  const to = toTyped.trim()
  if (!/^\d{1,6}$/.test(from) || !/^\d{1,6}$/.test(to))
    return 'Use numbers only, such as 101 and 120.'
  const start = Number(from)
  const end = Number(to)
  if (end < start) return 'The last room should be after the first.'
  if (end - start + 1 > MAX_ROOMS_AT_ONCE)
    return `Up to ${MAX_ROOMS_AT_ONCE} rooms at a time, please.`
  const width = from.length === to.length ? from.length : 0
  const rooms: string[] = []
  for (let n = start; n <= end; n++) rooms.push(width ? String(n).padStart(width, '0') : String(n))
  return rooms
}

// One room's number, tidied, or null when there is nothing usable.
export function cleanRoomNumber(typed: string): string | null {
  const tidy = typed.replace(/\s+/g, ' ').trim()
  return tidy.length >= 1 && tidy.length <= 40 ? tidy : null
}

// Sort the way a person reads a corridor: 9 before 10, "Suite 2" before
// "Suite 10", letters after numbers.
export function compareRooms(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' })
}

// What a venue calls its places: rooms in a hotel, screens in a restaurant.
export function placeWord(kind: 'hotel' | 'restaurant', plural = true): string {
  if (kind === 'restaurant') return plural ? 'screens' : 'screen'
  return plural ? 'rooms' : 'room'
}
