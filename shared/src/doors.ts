// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * doors.ts: the six big buttons a guest first sees on the TV's Concierge,
 * and what is behind each: Order food, Order drinks, Housekeeping, Front
 * desk, Taxi and airport, Good to know.
 *
 * Why: Anthony, 2026-12-28, of thirteen small tiles with "Housekeeping" on
 * five of them: "these designs must be in the way that the guests would
 * easily understand what to do ... anyone who knows how to operate their
 * smartphone". Six words to read, food first, and the rest one press in.
 *
 * Never: show a button with nothing behind it (the hotel switched it all
 * off); open a page with a single thing on it (the button is that thing).
 */
import { conciergeOffer, type ConciergeItem, type ConciergeKind } from './concierge'

export type DoorKey = 'food' | 'drinks' | 'housekeeping' | 'desk' | 'rides' | 'info'
export type Door = {
  key: DoorKey
  title: string
  line: string
  // What is behind it: one thing (OK does it) or several (OK opens a page).
  items: ConciergeItem[]
}

// ===== 1. The buttons, in order, and what each may hold ======================
// The short words build the line under a group, first ones first.
const GROUPS: { key: DoorKey; title: string; kinds: [ConciergeKind, string][] }[] = [
  {
    key: 'housekeeping',
    title: 'Housekeeping',
    kinds: [
      ['towels', 'towels'],
      ['pillows', 'pillows'],
      ['cleaning', 'cleaning'],
      ['laundry', 'laundry'],
      ['toiletries', 'toiletries'],
    ],
  },
  {
    key: 'desk',
    title: 'Front desk',
    kinds: [
      ['wake_up', 'wake up call'],
      ['late_checkout', 'late checkout'],
      ['call_me', 'call me'],
    ],
  },
  {
    key: 'rides',
    title: 'Taxi and airport',
    kinds: [
      ['taxi', 'a taxi'],
      ['airport', 'a ride to the airport'],
    ],
  },
]
// More than this and the line under the button runs onto a second row.
const MOST_WORDS = 4

// ===== 2. The buttons this hotel shows =======================================
export function conciergeDoors(off: readonly string[], info: boolean): Door[] {
  const offer = conciergeOffer(off)
  const find = (kind: string) => offer.filter((i) => i.kind === kind)
  const doors: Door[] = []

  const food = find('room_service')
  if (food[0]) doors.push({ key: 'food', title: 'Order food', line: food[0].line, items: food })
  const drinks = find('bar_service')
  if (drinks[0])
    doors.push({ key: 'drinks', title: 'Order drinks', line: drinks[0].line, items: drinks })

  for (const group of GROUPS) {
    // On its page the things keep the list's own order.
    const items = offer.filter((i) => group.kinds.some(([kind]) => kind === i.kind))
    if (items.length === 0) continue
    if (items.length === 1) {
      const [only] = items
      doors.push({ key: group.key, title: only!.title, line: only!.line, items })
      continue
    }
    const words = group.kinds
      .filter(([kind]) => items.some((i) => i.kind === kind))
      .slice(0, MOST_WORDS)
      .map(([, word]) => word)
      .join(', ')
    const line = words.charAt(0).toUpperCase() + words.slice(1)
    doors.push({ key: group.key, title: group.title, line, items })
  }

  if (info)
    doors.push({
      key: 'info',
      title: 'Good to know',
      line: 'Wi-Fi, meal times, numbers',
      items: [],
    })
  return doors
}
