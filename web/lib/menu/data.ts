// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/menu/data.ts: reading and saving a restaurant's dishes.
 *
 * Why: one place for every query the Menu screen makes, so the screen only
 * draws. Each function returns the data, or a sentence in plain words.
 *
 * Never: delete a dish. Removing one archives it (archived_at), so the
 * history stays whole and it can be put back. The database has no delete
 * grant either.
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import { keepAnswer } from '@/lib/early/kept'
import { TOO_LATE } from '@/lib/venues/removed'

// ===== 1. Shapes =============================================================
export type Dish = {
  id: string
  section: string
  name: string
  price_minor: number | null
  note: string | null
  sold_out: boolean
  sort_order: number
  archived_at: string | null
  // Who sells it: the kitchen or the bar (20261216190000_departments).
  department?: 'kitchen' | 'bar'
  // Its picture on the TVs (20261231090100_picture_labels.sql).
  photo_id?: string | null
  photo?: { object_key: string; archived_at: string | null } | null
}

export type DishChanges = Partial<Omit<Dish, 'id' | 'photo'>>

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

const FIELDS =
  'id, section, name, price_minor, note, sold_out, sort_order, archived_at, department, photo_id, photo:venue_photos!dishes_photo_same_venue(object_key, archived_at)'

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (error.code === '55000') return TOO_LATE
  if (error.code === '54000') return 'A menu can hold 500 dishes. Remove some first.'
  if (error.code === '42501') return 'Only someone with admin access can change the menu.'
  if (noConnection(m)) return NO_CONNECTION
  if (error.code === '23514') return 'Please check the name, section and price.'
  return 'That did not work. Please try again.'
}

// ===== 2. Read ===============================================================
export async function listDishes(db: SupabaseClient, venueId: string): Promise<Answer<Dish[]>> {
  const { data, error } = await db
    .from('dishes')
    .select(FIELDS)
    .eq('venue_id', venueId)
    .order('sort_order')
  if (error) return { data: null, problem: problem(error) }
  return keepAnswer('dishes', venueId, { data: (data ?? []) as unknown as Dish[], problem: null })
}

// One dish again, after its picture changed.
export async function readDish(db: SupabaseClient, id: string): Promise<Answer<Dish>> {
  const { data, error } = await db.from('dishes').select(FIELDS).eq('id', id).single()
  if (error) return { data: null, problem: problem(error) }
  return { data: data as unknown as Dish, problem: null }
}

// ===== 3. Write ==============================================================
export async function addDish(
  db: SupabaseClient,
  venueId: string,
  dish: Pick<Dish, 'section' | 'name' | 'price_minor' | 'note' | 'sort_order' | 'department'>,
): Promise<Answer<Dish>> {
  const { data, error } = await db
    .from('dishes')
    .insert({ venue_id: venueId, ...dish })
    .select(FIELDS)
    .single()
  if (error) return { data: null, problem: problem(error) }
  return { data: data as unknown as Dish, problem: null }
}

export async function saveDish(
  db: SupabaseClient,
  id: string,
  changes: DishChanges,
): Promise<Answer<Dish>> {
  const { data, error } = await db
    .from('dishes')
    .update(changes)
    .eq('id', id)
    .select(FIELDS)
    .single()
  if (error) return { data: null, problem: problem(error) }
  return { data: data as unknown as Dish, problem: null }
}
