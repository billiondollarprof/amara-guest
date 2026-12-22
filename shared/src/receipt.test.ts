// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { billFor, departmentOwed } from './bill'
import { departmentReceipt, receiptFor } from './receipt'

const charges = [
  { id: 'c1', what: 'Jollof rice', area: 'kitchen', amount_minor: 1_200_000 },
  { id: 'c2', what: 'Chapman', area: 'bar', amount_minor: 250_000 },
]
const payments = [
  {
    id: 'p1',
    amount_minor: 8_000_000,
    method: 'cash',
    purpose: 'room' as const,
    note: null,
    taken_at: 'x',
  },
  {
    id: 'p2',
    amount_minor: 500_000,
    method: 'pos',
    purpose: 'extra' as const,
    note: 'Laundry',
    taken_at: 'y',
  },
]
const bill = billFor(2, 5_000_000, payments, charges, { kind: 'percent', value: 10 })
const input = {
  nights: 2,
  nightPriceMinor: 5_000_000,
  charges,
  payments,
  bill,
  discountNote: 'Welcome back',
}

describe('receiptFor', () => {
  it('the whole stay lists everything, the coupon, the total, what was paid and what is left', () => {
    const r = receiptFor(input, 'whole')
    expect(r.lines.map((l) => l.what)).toEqual(['Room, 2 nights', 'Jollof rice', 'Chapman'])
    expect(r.discount).toEqual({ note: 'Welcome back', amountMinor: 1_145_000 })
    expect(r.totalMinor).toBe(11_450_000 - 1_145_000)
    expect(r.paidMinor).toBe(8_000_000)
    expect(r.owedMinor).toBe(2_305_000)
    expect(r.payments).toHaveLength(2)
  })
  it('a department receipt holds only what it sold', () => {
    const r = receiptFor(input, 'area:bar')
    expect(r.lines).toEqual([{ what: 'Chapman', amountMinor: 250_000 }])
    expect(r.totalMinor).toBe(250_000)
    expect(r.discount).toBeNull()
    expect(r.owedMinor).toBeNull()
  })
  it('one thing alone holds only that thing', () => {
    const r = receiptFor(input, 'charge:c1')
    expect(r.lines).toEqual([{ what: 'Jollof rice', amountMinor: 1_200_000 }])
    expect(r.totalMinor).toBe(1_200_000)
    expect(r.payments).toEqual([])
  })
  it("a department's own window never carries the room, the coupon or the stay's balance", () => {
    const r = receiptFor(departmentReceipt([charges[0]!], [], 1_200_000), 'whole')
    expect(r.lines.map((l) => l.what)).toEqual(['Jollof rice'])
    expect(r.discount).toBeNull()
    expect(r.totalMinor).toBe(1_200_000)
    expect(r.owedMinor).toBe(1_200_000)
  })
  it('a department is owed its sales less payments for it, never more than the stay owes', () => {
    const paid = [{ area: 'kitchen', amount_minor: 200_000 }]
    expect(departmentOwed('kitchen', charges, paid, 9_000_000)).toBe(1_000_000)
    expect(departmentOwed('bar', charges, paid, 9_000_000)).toBe(250_000)
    expect(departmentOwed('kitchen', charges, paid, 300_000)).toBe(300_000)
    expect(departmentOwed('kitchen', charges, paid, 0)).toBe(0)
  })
  it('the room alone, and one payment alone', () => {
    expect(receiptFor(input, 'room').totalMinor).toBe(10_000_000)
    const p = receiptFor(input, 'pay:p2')
    expect(p.payments.map((x) => x.id)).toEqual(['p2'])
    expect(p.paidMinor).toBe(500_000)
    expect(p.totalMinor).toBeNull()
  })
})
