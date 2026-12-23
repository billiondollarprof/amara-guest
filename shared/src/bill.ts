// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * bill.ts: what a stay costs and what is still to pay.
 *
 * The rules (Anthony, 2026-12-14, request 31):
 *   - A stay is charged per night at the price a night it checked in at
 *     (its room type's price then).
 *   - Nights run from the day the guest came to the day they are due out.
 *     With no checkout day set yet, the nights so far, at least one.
 *   - Whatever the guest takes (food, drinks, laundry) is a charge on the
 *     bill (Anthony, 2026-12-16, HOTEL-OPS.md item 2).
 *   - Payments are for the bill or for an extra paid on the spot. Only bill
 *     payments reduce what is still to pay; an extra settles itself.
 *     Collected is everything taken.
 *   - A discount takes a percent or an amount off the nights and charges, never
 *     more than they come to (Anthony, 2026-12-22).
 *   - The same sum is private.bill_owed in the database, which refuses a
 *     check out while anything is owed. Change both together.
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
export type ChargeLine = { amount_minor: number }

// One discount on a stay (20261222090000_bill_discount): a percent of the
// nights and charges, or an amount, never more than they come to.
export type Discount = { kind: 'percent' | 'amount'; value: number; note?: string | null }

export type Bill = {
  // The nights and the charges, before any discount.
  subtotalMinor: number
  // What the discount takes off; 0 with none.
  discountMinor: number
  // Nights times the price a night; null when the stay has no price.
  roomMinor: number | null
  // Everything the guest took, on the bill.
  chargesMinor: number
  paidRoomMinor: number
  paidExtrasMinor: number
  collectedMinor: number
  // Still to pay: the nights and the charges, less bill payments. null
  // when there is no price a night and nothing else on the bill.
  owedMinor: number | null
}

export function billFor(
  nights: number,
  nightPriceMinor: number | null,
  payments: PaymentLine[],
  charges: ChargeLine[] = [],
  discount: Discount | null = null,
): Bill {
  let paidRoomMinor = 0
  let paidExtrasMinor = 0
  for (const p of payments) {
    if (p.purpose === 'extra') paidExtrasMinor += p.amount_minor
    else paidRoomMinor += p.amount_minor
  }
  let chargesMinor = 0
  for (const c of charges) chargesMinor += c.amount_minor
  const roomMinor = nightPriceMinor === null ? null : nights * nightPriceMinor
  const nothingToGoBy = roomMinor === null && chargesMinor === 0
  const subtotalMinor = (roomMinor ?? 0) + chargesMinor
  const discountMinor = !discount
    ? 0
    : discount.kind === 'percent'
      ? Math.round((subtotalMinor * discount.value) / 100)
      : Math.min(discount.value, subtotalMinor)
  return {
    subtotalMinor,
    discountMinor,
    roomMinor,
    chargesMinor,
    paidRoomMinor,
    paidExtrasMinor,
    collectedMinor: paidRoomMinor + paidExtrasMinor,
    owedMinor: nothingToGoBy ? null : Math.max(0, subtotalMinor - discountMinor - paidRoomMinor),
  }
}

// "1 night", "3 nights".
export const nightWords = (n: number) => (n === 1 ? '1 night' : `${n} nights`)

// Still owed for what one department sold: its sales less the payments for
// it, never more than the whole stay owes (private.department_money, the
// same sum in the database, 20261222120000_department_orders).
export function departmentOwed(
  job: string,
  charges: { area: string; amount_minor: number }[],
  payments: { area?: string | null; amount_minor: number }[],
  stayOwedMinor: number,
): number {
  const sum = (rows: { area?: string | null; amount_minor: number }[]) =>
    rows.filter((r) => r.area === job).reduce((n, r) => n + r.amount_minor, 0)
  return Math.max(0, Math.min(sum(charges) - sum(payments), stayOwedMinor))
}

// ===== 4. A discount, worked out both ways ===================================
// What a percent of the bill comes to, in the smallest unit.
export const percentToAmount = (subtotalMinor: number, percent: number): number =>
  Math.round((subtotalMinor * percent) / 100)

// What percent of the bill an amount is, to one place: 4.2, never 4.1666.
export const amountToPercent = (subtotalMinor: number, amountMinor: number): number =>
  subtotalMinor > 0 ? Math.round((amountMinor * 1000) / subtotalMinor) / 10 : 0
