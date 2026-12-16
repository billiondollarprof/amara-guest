// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * hooks.ts: a hotel's booking system tells Amara Guest about its bookings
 * (BUILD B.3).
 *
 *   POST /api/hooks/bookings
 *   Authorization: Bearer agh_...   the hotel's key, made in Details
 *   { "event": "booking" | "cancel" | "check_in" | "check_out", "id": ... }
 *
 * Why: each hotel's own booking system sends new, changed and cancelled
 * bookings, check ins and check outs. The key says which hotel; the
 * database decides what the message may do and answers one word
 * (20261215170100_booking_hook_event.sql). Only the key's fingerprint
 * (SHA-256) is sent on, so the key itself never reaches the database.
 *
 * Never: send back a guest's name or phone, or the database's error text;
 * pass on a key that is not well formed; log the key.
 */
import { rpc, type DbEnv } from './db'
import { nudge, type LiveEnv } from './live'

const KEY = /^agh_[0-9a-f]{64}$/
// A booking message is a few hundred characters; anything far longer is junk.
const MAX_BODY = 8000
const noStore = { 'cache-control': 'no-store' }

// 1. Each answer from hook_event, as an HTTP status. A booking system
//    retries on 5xx and 429, and stops on the others.
export const HOOK_STATUS: Record<string, number> = {
  ok: 200,
  same: 200,
  already: 200,
  unknown_key: 401,
  busy: 429,
  bad_event: 400,
  bad_id: 400,
  bad_name: 400,
  bad_phone: 400,
  bad_days: 400,
  bad_room: 400,
  unknown_room: 404,
  unknown_room_type: 404,
  no_room_free: 409,
  room_type_mismatch: 409,
  bad_paid: 400,
  unknown_booking: 404,
  room_booked: 409,
  room_occupied: 409,
  closed: 409,
  not_today: 409,
  refused: 409,
}

// 2. The key's fingerprint, as the database stores it: SHA-256 in hex.
export async function fingerprint(key: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function hooksRoute(
  request: Request,
  url: URL,
  env: DbEnv & Partial<LiveEnv>,
): Promise<Response | null> {
  if (url.pathname !== '/api/hooks/bookings') return null
  if (request.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 })
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    return Response.json({ error: 'not_set_up' }, { status: 503 })

  // ===== 3. The key ==========================================================
  const auth = request.headers.get('authorization') ?? ''
  const key = auth.startsWith('Bearer ') ? auth.slice(7).trim() : ''
  if (!KEY.test(key))
    return Response.json({ result: 'unknown_key' }, { status: 401, headers: noStore })

  // ===== 4. The message ======================================================
  const text = await request.text()
  if (text.length > MAX_BODY)
    return Response.json({ result: 'too_long' }, { status: 413, headers: noStore })
  let body: unknown = null
  try {
    // Postgres cannot hold the character \u0000, so it is dropped first.
    body = JSON.parse(text.replace(/\\u0000/gi, ''))
  } catch {
    body = null
  }
  if (!body || typeof body !== 'object' || Array.isArray(body))
    return Response.json({ result: 'bad_event' }, { status: 400, headers: noStore })

  // ===== 5. The database decides ============================================
  const answer = (await rpc(env, 'hook_event', {
    p_key_hash: await fingerprint(key),
    p_body: body,
  })) as { result?: unknown } | null
  const word =
    typeof answer?.result === 'string' && answer.result in HOOK_STATUS ? answer.result : 'refused'

  // ===== 6. A check in or out: the venue's TVs look again (live.ts) ==========
  const event = (body as { event?: unknown }).event
  if (word === 'ok' && (event === 'check_in' || event === 'check_out') && env.LIVE) {
    try {
      const venue = await rpc(env, 'hook_live_venue', { p_key_hash: await fingerprint(key) })
      if (typeof venue === 'string') await nudge(env as LiveEnv, venue)
    } catch {
      // The TVs ask again on their own within minutes; the message stands.
    }
  }
  return Response.json({ result: word }, { status: HOOK_STATUS[word], headers: noStore })
}
