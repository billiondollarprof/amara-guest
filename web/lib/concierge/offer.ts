// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/concierge/offer.ts: what a hotel room's Concierge offers, read safely
 * from the Worker's answer, and the words a guest reads after asking. Used
 * by the TV (app/tv/_concierge) and the guest's phone (app/o).
 *
 * Why: the TV and the phone are one Concierge with one set of rules, so a
 * request reads the same on both.
 *
 * Never: promise a time the hotel has not agreed to; trust the shape of an
 * answer that came over the network.
 */
import { clockWords } from '@amara/shared'

// ===== 1. What is offered ====================================================
export type Ask = { kind: string; choice: string | null; askedAt: string; doneAt: string | null }
// A dish the TV may offer: priced, on, this hotel's (tv_concierge).
// Each dish is sold by one department: the kitchen or the bar.
export type Job = 'kitchen' | 'bar'
export type MenuDish = {
  id: string
  section: string
  name: string
  priceMinor: number
  department: Job
}
// A department's own name and the number to dial for it, as the hotel set
// them (staff Menu, Departments).
export type Department = { job: Job; name: string; dial: string | null }
export type Offer = {
  kind: 'hotel' | 'restaurant'
  off: string[]
  guest: boolean
  asks: Ask[]
  menu: MenuDish[]
  departments: Department[]
}

export function readOfferBody(body: Partial<Offer>): Offer {
  return {
    kind: body.kind === 'restaurant' ? 'restaurant' : 'hotel',
    off: Array.isArray(body.off) ? body.off : [],
    guest: body.guest === true,
    asks: Array.isArray(body.asks) ? body.asks : [],
    menu: Array.isArray(body.menu)
      ? body.menu.map((d) => ({ ...d, department: d.department === 'bar' ? 'bar' : 'kitchen' }))
      : [],
    departments: Array.isArray(body.departments)
      ? body.departments.filter((d) => d.job === 'kitchen' || d.job === 'bar')
      : [],
  }
}

// The department a dining button belongs to, and its name until the hotel
// gives it one.
export const MENU_OF: Record<string, Job> = { room_service: 'kitchen', bar_service: 'bar' }
export const FALLBACK: Record<Job, string> = { kitchen: 'Kitchen', bar: 'Bar' }

// ===== 2. The words =========================================================
// "Asked at 9:12 pm" or "Done", from this stay's newest request of a kind.
// An order from a menu says so: "Ordered at 9:12 pm". A department with no
// menu was only asked to call.
export function stateWords(asks: Ask[], kind: string, ordered = false): string | null {
  const last = asks.find((a) => a.kind === kind)
  if (!last) return null
  if (last.doneAt) return 'Done'
  // A time was picked: that is the time to show, never the time of asking,
  // which reads as "your wake up call is at 9:12 pm". Asked, not promised.
  if (/^\d{2}:\d{2}$/.test(last.choice ?? '')) return `Asked for ${clockWords(last.choice!)}`
  const at = new Date(last.askedAt)
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  const what = ordered ? 'Ordered' : MENU_OF[kind] ? 'Call asked for' : 'Asked'
  return `${what} at ${clockWords(hhmm)}`
}

export function afterWords(result: string, what: string): string {
  if (result === 'ok') return `Thank you. The team has your request: ${what}.`
  if (result === 'asked') return 'The team already has this request. Thank you for your patience.'
  if (result === 'no_guest') return 'Requests open once a guest is checked in to this room.'
  if (result === 'busy')
    return 'For anything more, please call the front desk from your room phone.'
  if (result === 'sold_out') return 'Something you chose has just run out. Please choose again.'
  if (result === 'off') return 'This is not offered just now. The front desk will gladly help.'
  return 'That did not send. Please try again, or call the front desk.'
}

export function orderWordsAfter(result: string, place: string): string {
  if (result === 'ok') return `Thank you. ${place} has your order.`
  if (result === 'asked')
    return `${place} is already preparing your order. For anything more, please call from your room phone.`
  return afterWords(result, 'your order')
}
