// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * concierge.ts: what the Concierge on a hotel room's TV offers, and how a
 * request reads to staff (BUILD 4.2, PLAN.md section 7).
 *
 * Why: the guest works it with the remote, so nothing is typed. Each thing
 * a guest can ask for is a kind from this list, with at most one choice
 * from its own short list (a time, how soon). The database keeps the same
 * list (private.concierge_kinds, private.concierge_choice_ok in
 * 20261216030000_concierge.sql) and refuses anything else.
 *
 * Never: add a kind here without adding it to the database too; promise a
 * time ("in 10 minutes") the hotel has not agreed to.
 */

// ===== 1. The kinds ==========================================================
export type ConciergeKind =
  | 'towels'
  | 'pillows'
  | 'toiletries'
  | 'cleaning'
  | 'laundry'
  | 'room_service'
  | 'bar_service'
  | 'wake_up'
  | 'late_checkout'
  | 'taxi'
  | 'airport'
  | 'call_me'

export type ConciergeItem = {
  kind: ConciergeKind
  // The group it sits in on the TV.
  group: 'Housekeeping' | 'Dining' | 'Your stay' | 'Getting around'
  // What the TV's tile says, and the line under it.
  title: string
  line: string
  // What the guest picks before asking, if anything: [value, words].
  choices?: [string, string][]
  // The question over the choices.
  ask?: string
}

// "06:30" -> "6:30 am"; "13:00" -> "1 pm"; "12:00" -> "12 noon".
export function clockWords(hhmm: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm)
  if (!m) return hhmm
  const hour = Number(m[1])
  const minutes = m[2] === '00' ? '' : `:${m[2]}`
  if (hour === 12 && !minutes) return '12 noon'
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  return `${twelve}${minutes} ${hour < 12 ? 'am' : 'pm'}`
}

// Half hours from 4:00 am to 11:30 am, as the database allows.
const WAKE_TIMES: [string, string][] = Array.from({ length: 16 }, (_, i) => {
  const hhmm = `${String(4 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`
  return [hhmm, clockWords(hhmm)]
})

export const CONCIERGE_ITEMS: ConciergeItem[] = [
  { kind: 'towels', group: 'Housekeeping', title: 'Fresh towels', line: 'Brought to your room' },
  { kind: 'pillows', group: 'Housekeeping', title: 'Extra pillows', line: 'Brought to your room' },
  {
    kind: 'toiletries',
    group: 'Housekeeping',
    title: 'Toiletries',
    line: 'Soap, shampoo and more',
  },
  {
    kind: 'cleaning',
    group: 'Housekeeping',
    title: 'Clean my room',
    line: 'Housekeeping will come',
  },
  {
    kind: 'laundry',
    group: 'Housekeeping',
    title: 'Laundry',
    line: 'We collect it from your room',
  },
  {
    kind: 'room_service',
    group: 'Dining',
    title: 'Room service',
    line: 'We call your room to take your order',
  },
  {
    kind: 'bar_service',
    group: 'Dining',
    title: 'Drinks',
    line: 'From the bar, brought to your room',
  },
  {
    kind: 'wake_up',
    group: 'Your stay',
    title: 'Wake up call',
    line: 'We ring your room phone',
    ask: 'What time should we wake you?',
    choices: WAKE_TIMES,
  },
  {
    kind: 'late_checkout',
    group: 'Your stay',
    title: 'Late checkout',
    line: 'Ask to stay a little longer',
    ask: 'Until what time?',
    choices: ['13:00', '14:00', '15:00', '16:00'].map((t) => [t, clockWords(t)]),
  },
  { kind: 'call_me', group: 'Your stay', title: 'Call me', line: 'The front desk rings your room' },
  {
    kind: 'taxi',
    group: 'Getting around',
    title: 'A taxi',
    line: 'Waiting for you at the entrance',
    ask: 'When do you need it?',
    choices: [
      ['now', 'As soon as possible'],
      ['30', 'In 30 minutes'],
      ['60', 'In 1 hour'],
    ],
  },
  {
    kind: 'airport',
    group: 'Getting around',
    title: 'Airport transfer',
    line: 'We call your room to arrange it',
  },
]

export const CONCIERGE_GROUPS: ConciergeItem['group'][] = [
  'Housekeeping',
  'Dining',
  'Your stay',
  'Getting around',
]

export function conciergeItem(kind: string): ConciergeItem | undefined {
  return CONCIERGE_ITEMS.find((i) => i.kind === kind)
}

// What the TV offers: the list without what the hotel switched off.
export function conciergeOffer(off: readonly string[]): ConciergeItem[] {
  return CONCIERGE_ITEMS.filter((i) => !off.includes(i.kind))
}

// ===== 2. How a request reads ================================================
// To staff: "Wake up call, 6:30 am"; "A taxi, in 30 minutes".
export function requestWords(kind: string, choice: string | null): string {
  const item = conciergeItem(kind)
  if (!item) return kind
  const picked = item.choices?.find(([value]) => value === choice)?.[1]
  if (!picked) return item.title
  return `${item.title}, ${kind === 'late_checkout' ? `until ${picked}` : picked.charAt(0).toLowerCase() + picked.slice(1)}`
}

// Room service ordered from the TV's menu: "2 × Jollof rice, Chapman".
export type OrderLine = { dish: string; qty: number; name: string }

export function orderWords(items: readonly OrderLine[]): string {
  return items.map((i) => (i.qty > 1 ? `${i.qty} × ${i.name}` : i.name)).join(', ')
}

// How any request reads to staff, with the dishes when it was an order.
export function requestLine(
  kind: string,
  choice: string | null,
  items?: readonly OrderLine[] | null,
): string {
  if (kind === 'room_service' && items && items.length > 0)
    return `Room service: ${orderWords(items)}`
  if (kind === 'bar_service' && items && items.length > 0) return `Drinks: ${orderWords(items)}`
  return requestWords(kind, choice)
}

// ===== The number to dial for a request (HOTEL-OPS.md item 4) ================
// The hotel names its numbers itself ("Housekeeping", "Reception"), so the
// tile finds its job's number by the usual words for that job.
const DIAL_WORDS: Record<RequestJob, string[]> = {
  kitchen: ['kitchen', 'room service', 'restaurant', 'dining', 'food'],
  bar: ['bar', 'lounge', 'drinks'],
  housekeeping: ['housekeeping', 'house keeping', 'laundry'],
  front_desk: ['front desk', 'reception', 'frontdesk', 'concierge'],
}

export function dialFor(
  kind: string,
  dial: readonly { number: string; label: string }[],
): string | null {
  const words = DIAL_WORDS[requestJob(kind)]
  const found = dial.find((d) => words.some((w) => d.label.toLowerCase().includes(w)))
  return found?.number ?? null
}

// ===== 3. The order on the staff screen =====================================
// Waiting ones first, the oldest at the top (asked first, served first);
// then the done ones, the most recently done first.
export type StaffRequest = { askedAt: string; doneAt: string | null }

export function requestOrder<T extends StaffRequest>(list: readonly T[]): T[] {
  const waiting = list.filter((r) => !r.doneAt).sort((a, b) => a.askedAt.localeCompare(b.askedAt))
  const done = list
    .filter((r) => r.doneAt)
    .sort((a, b) => (b.doneAt ?? '').localeCompare(a.doneAt ?? ''))
  return [...waiting, ...done]
}

// ===== Who does each request (HOTEL-OPS.md item 3) ===========================
// The same split as private.request_job in 20261216130000_request_jobs.sql.
// Food to the kitchen, the room's needs to housekeeping, the rest to the
// front desk. The front desk and admin access may pick up anything.
export type RequestJob = 'kitchen' | 'bar' | 'housekeeping' | 'front_desk'

const HOUSEKEEPING: readonly string[] = ['towels', 'pillows', 'toiletries', 'cleaning', 'laundry']

export function requestJob(kind: string): RequestJob {
  if (kind === 'room_service') return 'kitchen'
  if (kind === 'bar_service') return 'bar'
  if (HOUSEKEEPING.includes(kind)) return 'housekeeping'
  return 'front_desk'
}

// desk: this person works the desk (front desk, or admin access).
export function mayServe(role: string, desk: boolean, kind: string): boolean {
  return desk || role === requestJob(kind)
}

// An order of dishes or drinks, served by ticking what went up (the
// kitchen's room service, or the bar's drinks, 20261216190000_departments).
export function isOrder(kind: string): boolean {
  return kind === 'room_service' || kind === 'bar_service'
}

// Whether this person does the requests: front desk, kitchen, bar and
// housekeeping. Admins and managers only watch (Anthony, 2026-12-21), so
// the Requests button and card on Home are not theirs; the menu has the page.
export function servesRequests(role: string): boolean {
  return role === 'front_desk' || role === 'kitchen' || role === 'bar' || role === 'housekeeping'
}
