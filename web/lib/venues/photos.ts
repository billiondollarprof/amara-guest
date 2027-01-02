// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/photos.ts: a venue's own pictures for its TVs (BUILD 3.2).
 *
 * Adding one: the picture is shrunk on the phone first (at most 1920 by
 * 1080, made crisp, WebP: webp.ts), then the database gives a one-time ticket (admin access
 * only), unless the venue has this very picture already, then the bytes go
 * to the Worker with it (worker/src/photos.ts), which stores them in R2.
 *
 * Never: send the original file (a 40 MB photo from a camera is shrunk
 * first); delete a picture (removing archives it, as everywhere else).
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  LIGHT,
  PICTURES_A_LABEL,
  PICTURE_LABELS,
  STRONG,
  sharpen,
  type PictureLabel,
} from '@amara/shared'
import { TOO_LATE } from './removed'
import { toWebp } from './webp'

// ===== 1. Shapes =============================================================
export type Photo = {
  id: string
  object_key: string
  title: string | null
  // Where it plays; null for one from before labels. 'dish': a dish's picture.
  label?: PictureLabel | 'dish' | null
  sort_order: number
  state: 'waiting' | 'ready'
  added_at: string
  archived_at: string | null
}
export type PhotoChanges = Partial<Pick<Photo, 'title' | 'sort_order' | 'archived_at' | 'label'>>

export const TITLE_MAX = 40
const FIELDS = 'id, object_key, title, label, sort_order, state, added_at, archived_at'

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

export function photoAddress(key: string): string {
  return `/api/photos/${key}`
}

function problem(error: { message?: string; code?: string }): string {
  const m = (error.message ?? '').toLowerCase()
  if (error.code === '55000') return TOO_LATE
  if (error.code === '42501') return 'Only someone with admin access can change the pictures.'
  if (m.includes('label_full'))
    return `Each label can have ${PICTURES_A_LABEL} pictures. Remove one first.`
  // Put back, while the same picture was added again.
  if (error.code === '23505') return 'You have this picture already.'
  if (m.includes('too_many_tries'))
    return 'That is a lot of pictures in one hour. Please wait a while.'
  if (noConnection(m)) return NO_CONNECTION
  if (error.code === '23514') return `Please keep the title under ${TITLE_MAX} characters.`
  return 'That did not work. Please try again.'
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

// ===== 3. Shrink on the phone, and keep it sharp =============================
// The browser's best smoothing, as in Amara (dashboard.js, _amaraCompressImage).
function drawn(from: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const pen = canvas.getContext('2d')
  if (pen) {
    pen.imageSmoothingEnabled = true
    pen.imageSmoothingQuality = 'high'
    pen.drawImage(from, 0, 0, width, height)
  }
  return canvas
}

export async function shrink(file: File): Promise<Blob | null> {
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    return null
  }
  const scale = Math.min(1, 1920 / image.width, 1080 / image.height)
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  // By halves, then the last step. A big photo shrunk in one go loses its fine
  // lines on a browser that skips dots.
  let from: CanvasImageSource = image
  let [w, h] = [image.width, image.height]
  while (w > width * 2 && h > height * 2) {
    w = Math.round(w / 2)
    h = Math.round(h / 2)
    from = drawn(from, w, h)
  }
  const canvas = drawn(from, width, height)
  image.close()
  const pen = canvas.getContext('2d')
  if (!pen) return null
  // Crisp again: shrinking softens every edge (shared/src/sharpen.ts).
  const dots = pen.getImageData(0, 0, width, height)
  sharpen(dots.data, width, height, scale < 1 ? STRONG : LIGHT)
  pen.putImageData(dots, 0, 0)
  return toWebp(canvas)
}

// The file's fingerprint: the same picture gives the same one, whoever sends it.
async function printOf(file: File): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(sum)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// ===== 4. Add ================================================================
export async function addPhoto(
  db: SupabaseClient,
  venueId: string,
  file: File,
  // Where it plays, or the dish it is of.
  goes: { label: PictureLabel } | { dish: string },
): Promise<Answer<true>> {
  const small = await shrink(file)
  if (!small) return { data: null, problem: 'That file is not a picture. Please choose a photo.' }
  const { data, error } = await db.rpc('picture_ticket', {
    p_venue_id: venueId,
    p_label: 'dish' in goes ? 'dish' : goes.label,
    p_print: await printOf(file),
    p_dish_id: 'dish' in goes ? goes.dish : null,
  })
  if (error) return { data: null, problem: problem(error) }
  const { ticket, already } = (data ?? {}) as { ticket?: string; already?: string }
  // Here already: a dish uses that one; on the TVs it is enough once.
  if (already !== undefined) {
    if ('dish' in goes) return { data: true, problem: null }
    const where = PICTURE_LABELS[already as PictureLabel]
    return {
      data: null,
      problem: `You have this picture already${where ? `, under ${where}` : ''}.`,
    }
  }
  if (!ticket) return { data: null, problem: 'That did not work. Please try again.' }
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
