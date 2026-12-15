// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/photos.ts: a venue's own pictures for its TVs (BUILD 3.2).
 *
 * Adding one: the picture is shrunk on the phone first (at most 1920 by
 * 1080, WebP, or JPEG where the browser cannot make WebP), then the
 * database gives a one-time ticket (admin access only), then the bytes go
 * to the Worker with it (worker/src/photos.ts), which stores them in R2.
 *
 * Never: send the original file (a 40 MB photo from a camera is shrunk
 * first); delete a picture (removing archives it, as everywhere else).
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { TOO_LATE } from './removed'

// ===== 1. Shapes =============================================================
export type Photo = {
  id: string
  object_key: string
  title: string | null
  sort_order: number
  state: 'waiting' | 'ready'
  added_at: string
  archived_at: string | null
}
export type PhotoChanges = Partial<Pick<Photo, 'title' | 'sort_order' | 'archived_at'>>

export const MAX_PHOTOS = 12
export const TITLE_MAX = 40
const FIELDS = 'id, object_key, title, sort_order, state, added_at, archived_at'

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

export function photoAddress(key: string): string {
  return `/api/photos/${key}`
}

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (error.code === '55000') return TOO_LATE
  if (error.code === '42501') return 'Only someone with admin access can change the pictures.'
  if (m.includes('too_many_photos'))
    return `A venue can have ${MAX_PHOTOS} pictures. Remove one first.`
  if (m.includes('too_many_tries'))
    return 'That is a lot of pictures in one hour. Please wait a while.'
  if (m.includes('fetch') || m.includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '23514') return `Please keep the title under ${TITLE_MAX} characters.`
  return 'That did not save. Please try again.'
}

// ===== 2. Read ===============================================================
// Every picture, removed ones too (Removed shows those).
export async function listPhotos(db: SupabaseClient, venueId: string): Promise<Answer<Photo[]>> {
  const { data, error } = await db
    .from('venue_photos')
    .select(FIELDS)
    .eq('venue_id', venueId)
    .order('sort_order')
    .order('added_at')
  if (error) return { data: null, problem: problem(error) }
  return { data: (data ?? []) as Photo[], problem: null }
}

// ===== 3. Shrink on the phone ================================================
export async function shrink(file: File): Promise<Blob | null> {
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    return null
  }
  const scale = Math.min(1, 1920 / image.width, 1080 / image.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const make = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85))
  const webp = await make('image/webp')
  if (webp && webp.type === 'image/webp') return webp
  return make('image/jpeg')
}

// ===== 4. Add ================================================================
export async function addPhoto(
  db: SupabaseClient,
  venueId: string,
  file: File,
): Promise<Answer<true>> {
  const small = await shrink(file)
  if (!small) return { data: null, problem: 'That file is not a picture. Please choose a photo.' }
  const { data, error } = await db.rpc('photo_ticket', { p_venue_id: venueId })
  if (error) return { data: null, problem: problem(error) }
  const ticket = (data as { ticket?: string } | null)?.ticket
  if (!ticket) return { data: null, problem: 'That did not save. Please try again.' }
  try {
    const res = await fetch(`/api/photos?t=${ticket}`, { method: 'PUT', body: small })
    if (res.ok) return { data: true, problem: null }
    if (res.status === 413) return { data: null, problem: 'That picture is too large.' }
    if (res.status === 415)
      return { data: null, problem: 'That file is not a picture. Please choose a photo.' }
    return { data: null, problem: 'The picture did not upload. Please try again.' }
  } catch {
    return { data: null, problem: 'No connection. Check the internet, then try again.' }
  }
}

// ===== 5. Title, order, remove, put back =====================================
export async function savePhoto(
  db: SupabaseClient,
  id: string,
  changes: PhotoChanges,
): Promise<Answer<Photo>> {
  const { data, error } = await db
    .from('venue_photos')
    .update(changes)
    .eq('id', id)
    .select(FIELDS)
    .single()
  if (error) return { data: null, problem: problem(error) }
  return { data: data as Photo, problem: null }
}
