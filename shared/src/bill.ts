// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * bill.ts: what a stay costs and what is still to pay.
 *
 * The rules (Anthony, 2026-12-14, request 31):
 *   - A stay is charged per night at the price a night it checked in at
 *     (its room type's price then).
 *   - Nights run from the day the guest came to the day they are due out.
 *     With no checkout day set yet, the nights so far, at least one.
 *   - Payments are for the room or for an extra. Only room payments reduce
 *     what is still to pay for the room; extras are money in for something
 *     else. Collected is everything taken.
 *
 * Days are counted in the venue's own time zone, so a guest who checks in
 * at 23:30 in Lagos has the Lagos day, whatever the server's clock says.
 *
 * Never: round money. Everything is in the smallest unit (kobo).
 */

// ===== 1. Days in a time zone ================================================
// "2026-12-14" for the moment given, as the venue's clock reads it.
export function dayIn(moment: Date, timeZone: string): string {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(moment)
}

// Whole days from one YYYY-MM-DD to another (negative when it is earlier).
export function daysBetween(from: string, to: string): number {
  const ms = Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)
  return Math.round(ms / 86_400_000)
}

// ===== 2. Nights =============================================================
export type Nights = { nights: number; soFar: boolean }

export function nightsFor(
  checkedInAt: string,
  expectedCheckout: string | null,
  now: Date,
  timeZone: string,
): Nights {
  const came = dayIn(new Date(checkedInAt), timeZone)
  if (expectedCheckout)
    return { nights: Math.max(1, daysBetween(came, expectedCheckout)), soFar: false }
  return { nights: Math.max(1, daysBetween(came, dayIn(now, timeZone))), soFar: true }
}

// ===== 3. The bill ===========================================================
export type PaymentLine = { amount_minor: number; purpose: 'room' | 'extra' }

export type Bill = {
  // Nights times the price a night; null when the stay has no price.
  roomMinor: number | null
  paidRoomMinor: number
  paidExtrasMinor: number
  collectedMinor: number
  // Still to pay for the room; null when there is no price to go by.
  owedMinor: number | null
}

export function billFor(
  nights: number,
  nightPriceMinor: number | null,
  payments: PaymentLine[],
): Bill {
  let paidRoomMinor = 0
  let paidExtrasMinor = 0
  for (const p of payments) {
    if (p.purpose === 'extra') paidExtrasMinor += p.amount_minor
    else paidRoomMinor += p.amount_minor
  }
  const roomMinor = nightPriceMinor === null ? null : nights * nightPriceMinor
  return {
    roomMinor,
    paidRoomMinor,
    paidExtrasMinor,
    collectedMinor: paidRoomMinor + paidExtrasMinor,
    owedMinor: roomMinor === null ? null : Math.max(0, roomMinor - paidRoomMinor),
  }
}

// "1 night", "3 nights".
export const nightWords = (n: number) => (n === 1 ? '1 night' : `${n} nights`)
