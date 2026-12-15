// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/roomTypes.ts: a hotel's room types, each with one price a
 * night (Standard, Executive, Suite...).
 *
 * Why: Anthony, 2026-12-14: "It's one price per type of room", set by admin
 * access only (owner, manager, supervisor). Prices are kept in the smallest
 * unit (kobo), as the menu's are.
 *
 * Never: delete a type. Removing one archives it, so a past stay still
 * knows its price. The database has no delete grant either.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { keepAnswer } from '@/lib/early/kept'
import { TOO_LATE } from './removed'

// ===== 1. Shapes =============================================================
export type RoomType = {
  id: string
  name: string
  price_minor: number | null
  sort_order: number
  archived_at: string | null
}

export type RoomTypeChanges = Partial<Omit<RoomType, 'id'>>

// The usual names, offered with one tap. Other types any name.
export const USUAL_TYPES = ['Standard', 'Deluxe', 'Executive', 'Suite']

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

const FIELDS = 'id, name, price_minor, sort_order, archived_at'

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (error.code === '55000') return TOO_LATE
  if (error.code === '23505') return 'There is already a room type with that name.'
  if (error.code === '54000') return 'A hotel can have 50 room types. Remove some first.'
  if (error.code === '42501')
    return 'Only the owner, a manager or a supervisor with admin access can set room types and prices.'
  if (m.includes('fetch') || m.includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '23514') return 'Please check the name and the price.'
  return 'That did not save. Please try again.'
}

// ===== 2. Read ===============================================================
export async function listRoomTypes(
  db: SupabaseClient,
  venueId: string,
): Promise<Answer<RoomType[]>> {
  const { data, error } = await db
    .from('room_types')
    .select(FIELDS)
    .eq('venue_id', venueId)
    .order('sort_order')
    .order('name')
  if (error) return { data: null, problem: problem(error) }
  return keepAnswer('types', venueId, { data: (data ?? []) as RoomType[], problem: null })
}

// ===== 3. Write ==============================================================
export async function addRoomType(
  db: SupabaseClient,
  venueId: string,
  type: Pick<RoomType, 'name' | 'price_minor' | 'sort_order'>,
): Promise<Answer<RoomType>> {
  const { data, error } = await db
    .from('room_types')
    .insert({ venue_id: venueId, ...type })
    .select(FIELDS)
    .single()
  if (error) return { data: null, problem: problem(error) }
  return { data: data as RoomType, problem: null }
}

export async function saveRoomType(
  db: SupabaseClient,
  id: string,
  changes: RoomTypeChanges,
): Promise<Answer<RoomType>> {
  const { data, error } = await db
    .from('room_types')
    .update(changes)
    .eq('id', id)
    .select(FIELDS)
    .single()
  if (error) return { data: null, problem: problem(error) }
  return { data: data as RoomType, problem: null }
}
