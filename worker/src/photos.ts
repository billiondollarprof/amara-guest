// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * photos.ts: a venue's own pictures for its TVs, kept in Cloudflare R2
 * (BUILD 3.2, migration 20261215030000_venue_photos.sql).
 *
 *   PUT /api/photos?t=TICKET     the picture's bytes. The ticket comes from
 *                                the database (photo_ticket, admin access
 *                                only) and works once, for 10 minutes.
 *   GET /api/photos/venues/V/P   a picture, for the TV and the staff app.
 *   cleanUpPhotos()              the nightly clean up (index.ts, scheduled):
 *                                deletes pictures removed over 30 days ago,
 *                                and unfinished uploads, from R2 and the
 *                                database.
 *
 * Why: the phone is never trusted. The ticket says which venue and which
 * picture; the bytes must be a JPEG, PNG or WebP of at most 6 MB.
 *
 * Never: store under a key the caller chose; serve anything but a picture
 * key; pass the database's or R2's error text on.
 */
import { rpc, type DbEnv } from './db'

export interface PhotosEnv extends DbEnv {
  PICTURES?: R2Bucket
}

export const MAX_BYTES = 6 * 1024 * 1024
const TICKET = /^[0-9a-f]{64}$/
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const KEY = new RegExp(`^venues/${UUID}/${UUID}$`)

// ===== 1. What kind of picture the bytes are, from their first bytes ========
export function pictureType(bytes: Uint8Array): string | null {
  const at = (i: number) => bytes[i] ?? -1
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return 'image/jpeg'
  if (at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return 'image/png'
  const text = (from: number) =>
    String.fromCharCode(at(from), at(from + 1), at(from + 2), at(from + 3))
  if (text(0) === 'RIFF' && text(8) === 'WEBP') return 'image/webp'
  return null
}

// ===== 2. The routes ==========================================================
export async function photosRoute(
  request: Request,
  url: URL,
  env: PhotosEnv,
): Promise<Response | null> {
  if (url.pathname !== '/api/photos' && !url.pathname.startsWith('/api/photos/')) return null
  if (!env.PICTURES || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    return Response.json({ error: 'not_set_up' }, { status: 503 })

  // A picture, by its key.
  if (url.pathname.startsWith('/api/photos/')) {
    if (request.method !== 'GET') return Response.json({ error: 'method' }, { status: 405 })
    const key = url.pathname.slice('/api/photos/'.length)
    if (!KEY.test(key)) return Response.json({ error: 'not_found' }, { status: 404 })
    const found = await env.PICTURES.get(key)
    if (!found) return Response.json({ error: 'not_found' }, { status: 404 })
    return new Response(found.body, {
      headers: {
        'content-type': found.httpMetadata?.contentType ?? 'image/webp',
        // A key never gets new bytes: a new picture is a new key.
        'cache-control': 'public, max-age=31536000, immutable',
      },
    })
  }

  // A new picture.
  if (request.method !== 'PUT') return Response.json({ error: 'method' }, { status: 405 })
  const ticket = url.searchParams.get('t') ?? ''
  if (!TICKET.test(ticket)) return Response.json({ error: 'unknown' }, { status: 404 })
  const said = Number(request.headers.get('content-length') ?? '0')
  if (said > MAX_BYTES) return Response.json({ error: 'too_big' }, { status: 413 })
  const bytes = new Uint8Array(await request.arrayBuffer())
  if (bytes.byteLength > MAX_BYTES) return Response.json({ error: 'too_big' }, { status: 413 })
  const type = pictureType(bytes)
  if (!type) return Response.json({ error: 'not_a_picture' }, { status: 415 })

  // The ticket is spent only once the bytes are known to be a picture.
  const took = (await rpc(env, 'photo_take', { p_ticket: ticket })) as { key?: unknown } | null
  const key = typeof took?.key === 'string' ? took.key : ''
  if (!KEY.test(key)) return Response.json({ error: 'unknown' }, { status: 404 })
  await env.PICTURES.put(key, bytes, { httpMetadata: { contentType: type } })
  await rpc(env, 'photo_ready', { p_key: key })
  return Response.json({ ok: true, key }, { headers: { 'cache-control': 'no-store' } })
}

// ===== 3. The nightly clean up ===============================================
// R2 first, then the rows: a row left behind is listed again tomorrow; a
// file left behind would never be found.
export async function cleanUpPhotos(env: PhotosEnv): Promise<number> {
  if (!env.PICTURES || !env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY) return 0
  const listed = await rpc(env, 'photo_cleanup_list', {})
  const keys = (Array.isArray(listed) ? listed : []).filter(
    (k): k is string => typeof k === 'string' && k.startsWith('venues/'),
  )
  if (keys.length === 0) return 0
  await env.PICTURES.delete(keys)
  const gone = await rpc(env, 'photo_cleanup_done', { p_keys: keys })
  return typeof gone === 'number' ? gone : 0
}
