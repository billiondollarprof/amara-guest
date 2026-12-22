// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * receipt.ts: what a receipt says, for a stay or for one thing on it.
 *
 * The rules (Anthony, 2026-12-22, and BOOKINGS-AND-BILLS.md section 8): a
 * receipt shows everything bought or used, each by its full name with the
 * amount, then any discount, the total, what was paid and what is left. The
 * whole stay, only the room, only one department's sales, or one payment.
 * A receipt for one thing hides nothing: the full record stays.
 *
 * Never: work a sum anywhere but here and bill.ts. Round money.
 */
import type { Bill } from './bill'

export type ReceiptCharge = { what: string; area: string; amount_minor: number }
export type ReceiptPayment = {
  id: string
  amount_minor: number
  method: string
  purpose: 'room' | 'extra'
  note: string | null
  taken_at: string
}

export type ReceiptInput = {
  nights: number
  nightPriceMinor: number | null
  charges: ReceiptCharge[]
  payments: ReceiptPayment[]
  bill: Bill
  // The coupon's name, when a discount was given.
  discountNote: string | null
}

// 'whole', 'room', 'area:kitchen' or 'pay:<payment id>'.
export type ReceiptScope = string

export type ReceiptLine = { what: string; amountMinor: number }
export type Receipt = {
  lines: ReceiptLine[]
  discount: { note: string; amountMinor: number } | null
  // null for a receipt of one payment: it has no bill total of its own.
  totalMinor: number | null
  payments: ReceiptPayment[]
  paidMinor: number
  // What is still to pay on the stay: only on the whole stay's receipt.
  owedMinor: number | null
}

export function receiptFor(input: ReceiptInput, scope: ReceiptScope): Receipt {
  const { bill } = input
  const roomLine = (): ReceiptLine[] =>
    bill.roomMinor === null
      ? []
      : [
          {
            what: `Room, ${input.nights === 1 ? '1 night' : `${input.nights} nights`}`,
            amountMinor: bill.roomMinor,
          },
        ]
  const chargeLines = (list: ReceiptCharge[]): ReceiptLine[] =>
    list.map((c) => ({ what: c.what, amountMinor: c.amount_minor }))
  const sum = (lines: ReceiptLine[]) => lines.reduce((n, l) => n + l.amountMinor, 0)

  if (scope.startsWith('pay:')) {
    const mine = input.payments.filter((p) => p.id === scope.slice(4))
    return {
      lines: [],
      discount: null,
      totalMinor: null,
      payments: mine,
      paidMinor: mine.reduce((n, p) => n + p.amount_minor, 0),
      owedMinor: null,
    }
  }
  if (scope === 'room') {
    const lines = roomLine()
    return {
      lines,
      discount: null,
      totalMinor: sum(lines),
      payments: [],
      paidMinor: 0,
      owedMinor: null,
    }
  }
  if (scope.startsWith('area:')) {
    const lines = chargeLines(input.charges.filter((c) => c.area === scope.slice(5)))
    return {
      lines,
      discount: null,
      totalMinor: sum(lines),
      payments: [],
      paidMinor: 0,
      owedMinor: null,
    }
  }
  const lines = [...roomLine(), ...chargeLines(input.charges)]
  return {
    lines,
    discount:
      bill.discountMinor > 0
        ? { note: input.discountNote ?? 'Discount', amountMinor: bill.discountMinor }
        : null,
    totalMinor: sum(lines) - bill.discountMinor,
    payments: input.payments,
    paidMinor: bill.paidRoomMinor,
    owedMinor: bill.owedMinor,
  }
}
