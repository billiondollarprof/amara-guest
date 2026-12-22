// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/useInHouse.ts: loads who is in now, their rooms, the room types,
 * every payment and everything on their bills, in one go, and works out
 * each bill.
 *
 * Why: the list shows what each guest still owes, so the bills are needed
 * before the list is drawn, not one window at a time.
 *
 * Never: work money out anywhere but shared/src/bill.ts.
 */
'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { billFor, nightsFor, type Bill, type Nights } from '@amara/shared'
import { openStays, type OpenStay } from '@/lib/stays/data'
import { paymentsFor, type Payment } from '@/lib/stays/payments'
import { chargesFor, type Charge } from '@/lib/stays/charges'
import { listRooms, type Room, type Venue } from '@/lib/venues/data'
import { listRoomTypes, type RoomType } from '@/lib/venues/roomTypes'
import { keep, keptNow } from '@/lib/early/kept'

export type GuestInHouse = {
  stay: OpenStay
  room: Room | null
  type: RoomType | null
  // The price a night used: the stay's own, or its room type's today when
  // the type had no price at check in.
  nightPriceMinor: number | null
  priceFromToday: boolean
  nights: Nights
  bill: Bill
  payments: Payment[]
  charges: Charge[]
}

export function useInHouse(db: SupabaseClient, venue: Venue) {
  // What was loaded already shows at once; a fresh copy follows.
  const early = keptNow<Payment[]>('payments', venue.id)
  const [stays, setStays] = useState<OpenStay[] | null>(() =>
    early ? keptNow<OpenStay[]>('stays', venue.id) : null,
  )
  const [rooms, setRooms] = useState<Room[]>(() => keptNow<Room[]>('rooms', venue.id) ?? [])
  const [types, setTypes] = useState<RoomType[]>(() => keptNow<RoomType[]>('types', venue.id) ?? [])
  const [payments, setPayments] = useState<Payment[]>(() => early ?? [])
  const [charges, setCharges] = useState<Charge[]>(
    () => keptNow<Charge[]>('charges', venue.id) ?? [],
  )
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [s, r, t] = await Promise.all([
      openStays(db, venue.id),
      listRooms(db, venue.id),
      listRoomTypes(db, venue.id),
    ])
    if (s.problem !== null) return setProblem(s.problem)
    const ids = s.data.map((x) => x.id)
    const [p, c] = await Promise.all([paymentsFor(db, ids), chargesFor(db, ids)])
    if (p.problem !== null) return setProblem(p.problem)
    if (c.problem !== null) return setProblem(c.problem)
    setProblem(null)
    setStays(s.data)
    setRooms(r.data ?? [])
    setTypes(t.data ?? [])
    setCharges(keep('charges', venue.id, c.data))
    setPayments(keep('payments', venue.id, p.data))
  }, [db, venue.id])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const guests = useMemo((): GuestInHouse[] => {
    const roomById = new Map(rooms.map((r) => [r.id, r]))
    const typeById = new Map(types.map((t) => [t.id, t]))
    const now = new Date()
    return (stays ?? []).map((stay) => {
      const room = roomById.get(stay.room_id) ?? null
      const type = room?.room_type_id ? (typeById.get(room.room_type_id) ?? null) : null
      const own = stay.night_price_minor
      const nightPriceMinor = own ?? type?.price_minor ?? null
      const nights = nightsFor(stay.checked_in_at, stay.expected_checkout, now, venue.timezone)
      const mine = payments.filter((p) => p.stay_id === stay.id)
      const taken = charges.filter((c) => c.stay_id === stay.id)
      return {
        stay,
        room,
        type,
        nightPriceMinor,
        priceFromToday: own === null && nightPriceMinor !== null,
        nights,
        bill: billFor(
          nights.nights,
          nightPriceMinor,
          mine,
          taken,
          stay.discount_kind && stay.discount_value
            ? { kind: stay.discount_kind, value: stay.discount_value, note: stay.discount_note }
            : null,
        ),
        payments: mine,
        charges: taken,
      }
    })
  }, [stays, rooms, types, payments, charges, venue.timezone])

  return { loading: stays === null, problem, guests, reload: load }
}

// "Wed 16 Dec" for a YYYY-MM-DD day.
export function dayWords(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}
