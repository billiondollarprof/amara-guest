// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/data.ts: reading and saving venues and rooms.
 *
 * Why: one place for every query the venue screens make, so the screens
 * only draw. Each function returns the data, or a sentence in plain words
 * for the screen to show.
 *
 * Never: filter by venue here as a safety measure. RLS in the database is
 * what keeps venues apart; the venue_id here only says which one we mean.
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AreaKind, Job } from '@amara/shared'
import { keepAnswer } from '@/lib/early/kept'
import { TOO_LATE } from './removed'

// ===== 1. Shapes =============================================================
// The person's job at the venue (shared/access.ts says what each may do).
export type Role = Job
export type VenueKind = 'hotel' | 'restaurant'

export type Venue = {
  id: string
  name: string
  kind: VenueKind
  timezone: string
  wifi_name: string | null
  wifi_password: string | null
  breakfast_from: string | null
  breakfast_to: string | null
  lunch_from: string | null
  lunch_to: string | null
  dinner_from: string | null
  dinner_to: string | null
  checkout_time: string
  // Restaurants: how often the TV shows the thank-you with the QR code.
  thank_you_minutes: number
  // The money the menu is priced in, as three letters (NGN, USD).
  currency: string
  // Hotels: numbers to dial from the room phone, shown on the TV.
  dial_numbers: DialNumber[]
  // Hotels: what the Concierge on the TVs does not offer (BUILD 4.2).
  concierge_off?: string[]
  // Where the venue is, asked when it is set up (OPEN.md 46).
  country?: string | null
  city?: string | null
  address?: string | null
  // Who set it up: they deal with managers and admins (private.is_top).
  created_by?: string | null
  // Hotels: what a booking must pay to keep the room (BOOKINGS-AND-BILLS.md 2).
  booking_payment?: 'full' | 'part' | 'none'
}

export type DialNumber = { number: string; label: string }

// admin_access and the can_ ticks: the person's own access ticks (OPEN.md
// 45, 20261215090000_invite_ticks.sql), set by the job, changeable by an admin.
export type MyVenue = {
  role: Role
  admin_access?: boolean
  // Admin or manager, while they work another job for now.
  home_role?: 'admin' | 'manager' | null
  can_desk?: boolean
  can_guests?: boolean
  can_all?: boolean
  can_pair?: boolean
  // The person's own name at this venue, as the team list has it.
  full_name?: string | null
  venue: Venue
}

export type Room = {
  id: string
  number: string
  floor: string | null
  name: string | null
  // Which room type it is, for its price a night (lib/venues/roomTypes.ts).
  room_type_id: string | null
  archived_at: string | null
  // One of the hotel's areas (20261231090000_areas.sql), not a guest's room.
  area?: AreaKind | null
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (error.code === '55000') return TOO_LATE
  if (error.code === '23505') return 'That number is already in use here.'
  if (error.code === '54000') return 'That is more than one venue may hold.'
  if (m.includes('dial_numbers')) return 'Please check the numbers: up to 6, each with a name.'
  if (m.includes('thank_you_minutes')) return 'Please pick between 15 minutes and 12 hours.'
  if (m.includes('timezone')) return 'Please pick the time zone from the list.'
  if (m === 'country') return 'Please pick the country.'
  if (m === 'city') return 'Please give the city.'
  if (m === 'address') return 'Please use a shorter address.'
  if (m === 'role') return 'Please say who you are here.'
  if (noConnection(m)) return NO_CONNECTION
  if (error.code === '42501') return 'Only someone with admin access can change this.'
  return 'That did not work. Please try again.'
}

// ===== 2. Venues =============================================================
const VENUE_FIELDS =
  'id, name, kind, timezone, wifi_name, wifi_password, breakfast_from, breakfast_to, lunch_from, lunch_to, dinner_from, dinner_to, checkout_time, thank_you_minutes, currency, dial_numbers, concierge_off, country, city, address, created_by, booking_payment'

export async function myVenues(db: SupabaseClient, userId: string): Promise<Answer<MyVenue[]>> {
  const { data, error } = await db
    .from('venue_members')
    .select(
      `role, admin_access, home_role, can_desk, can_guests, can_all, can_pair, full_name, venue:venues(${VENUE_FIELDS})`,
    )
    .eq('user_id', userId)
    .order('created_at')
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as unknown as MyVenue[], problem: null }
}

// Who sets the venue up: a manager or the admin (OPEN.md 46; no owner job,
// 2026-12-21).
export type Registrant = 'manager' | 'admin'

export type NewVenue = {
  name: string
  kind: VenueKind
  timezone: string
  role: Registrant
  country: string
  city: string
  // Street and area. May wait until later.
  address: string
}

export async function registerVenue(db: SupabaseClient, v: NewVenue): Promise<Answer<string>> {
  const { data, error } = await db.rpc('register_venue', {
    p_name: v.name,
    p_kind: v.kind,
    p_timezone: v.timezone,
    p_role: v.role,
    p_country: v.country,
    p_city: v.city,
    p_address: v.address || null,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: data as string, problem: null }
}

export type VenueChanges = Partial<Omit<Venue, 'id'>>

export async function saveVenue(
  db: SupabaseClient,
  id: string,
  changes: VenueChanges,
): Promise<Answer<Venue>> {
  const { data, error } = await db
    .from('venues')
    .update(changes)
    .eq('id', id)
    .select(VENUE_FIELDS)
    .single()
  if (error) return { data: null, problem: problem(error) }
  return { data: data as Venue, problem: null }
}

// ===== 3. Rooms ==============================================================
const ROOM_FIELDS = 'id, number, floor, name, room_type_id, archived_at, area'

export async function listRooms(db: SupabaseClient, venueId: string): Promise<Answer<Room[]>> {
  const { data, error } = await db.from('rooms').select(ROOM_FIELDS).eq('venue_id', venueId)
  if (error) return { data: null, problem: problem(error) }
  // The hotel's areas are kept apart: nobody checks in to the Restaurant.
  const all = (data ?? []) as Room[]
  keepAnswer('areas', venueId, { data: all.filter((r) => r.area), problem: null })
  return keepAnswer('rooms', venueId, { data: all.filter((r) => !r.area), problem: null })
}

export async function listAreas(db: SupabaseClient, venueId: string): Promise<Answer<Room[]>> {
  const { data, error } = await db.from('rooms').select(ROOM_FIELDS).eq('venue_id', venueId)
  if (error) return { data: null, problem: problem(error) }
  const areas = ((data ?? []) as Room[]).filter((r) => r.area)
  return keepAnswer('areas', venueId, { data: areas, problem: null })
}

// The area's own row, made the first time. A name makes one of the hotel's own.
export async function wantArea(
  db: SupabaseClient,
  venueId: string,
  kind: AreaKind,
  name: string | null = null,
): Promise<Answer<string>> {
  const { data, error } = await db.rpc('tv_area', {
    p_venue_id: venueId,
    p_area: kind,
    p_name: name,
  })
  if (!error) return { data: data as string, problem: null }
  const m = (error.message ?? '').toLowerCase()
  if (m.includes('name_taken'))
    return { data: null, problem: 'A room or an area has that name already.' }
  if (m.includes('too_many_areas'))
    return { data: null, problem: 'That is the most areas a hotel can have. Remove one first.' }
  return { data: null, problem: problem(error) }
}

export async function addRooms(
  db: SupabaseClient,
  venueId: string,
  numbers: string[],
  floor: string | null,
  // The room type, at a hotel (OPEN 62); null at a restaurant.
  roomTypeId: string | null = null,
): Promise<Answer<Room[]>> {
  const rows = numbers.map((number) => ({
    venue_id: venueId,
    number,
    floor,
    room_type_id: roomTypeId,
  }))
  const { data, error } = await db.from('rooms').insert(rows).select(ROOM_FIELDS)
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as Room[], problem: null }
}

export async function saveRoom(
  db: SupabaseClient,
  id: string,
  changes: Partial<Pick<Room, 'number' | 'floor' | 'name' | 'room_type_id' | 'archived_at'>>,
): Promise<Answer<Room>> {
  const { data, error } = await db
    .from('rooms')
    .update(changes)
    .eq('id', id)
    .select(ROOM_FIELDS)
    .single()
  if (error) return { data: null, problem: problem(error) }
  return { data: data as Room, problem: null }
}
