// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * opinions.ts: Private Opinions, from the guest's phone (BUILD 4.1).
 *
 *   GET  /api/opinions?c=CODE   "where does this code lead?": the venue's
 *                               name and kind, and whether this stay has
 *                               already given its opinion. 404 if nowhere.
 *   POST /api/opinions          { code, mood 1 to 5, note, room } drops one. room:
 *                               what a guest in the restaurant typed, or nothing.
 *
 * Why: the guest is not signed in. The QR code on their TV holds a long
 * random code for their stay (or a restaurant's screen); the database
 * decides what that code may do (20261215010000_opinions.sql). These calls
 * share the opinions rate limit (limits.ts): 6 a minute per address.
 *
 * Never: send back a guest's name or phone, or the database's error text;
 * pass anything to the database that is not a well formed code.
 */
import { rpc, type DbEnv } from './db'

const CODE = /^[0-9a-f]{32}$/
// The note is cut to 1000 in the database; anything far longer is junk.
const MAX_BODY = 8000
const noStore = { 'cache-control': 'no-store' }

// What a phone sends; checked field by field below, as it may be anything.
type Sent = { code?: unknown; mood?: unknown; note?: unknown; room?: unknown }

// Each answer from opinion_drop, as an HTTP status.
const DROP_STATUS: Record<string, number> = {
  ok: 200,
  already: 409,
  unknown: 404,
  busy: 429,
  bad: 400,
}

export async function opinionsRoute(
  request: Request,
  url: URL,
  env: DbEnv,
): Promise<Response | null> {
  if (url.pathname !== '/api/opinions') return null
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    return Response.json({ error: 'not_set_up' }, { status: 503 })

  // ===== 1. Where does this code lead? =======================================
  if (request.method === 'GET') {
    const code = (url.searchParams.get('c') ?? '').toLowerCase()
    if (!CODE.test(code)) return Response.json({ error: 'unknown' }, { status: 404 })
    const where = (await rpc(env, 'opinion_where', { p_code: code })) as {
      venue?: unknown
      kind?: unknown
      already?: unknown
      asksRoom?: unknown
    } | null
    if (!where || typeof where.venue !== 'string')
      return Response.json({ error: 'unknown' }, { status: 404 })
    return Response.json(
      {
        venue: where.venue,
        kind: where.kind === 'restaurant' ? 'restaurant' : 'hotel',
        already: where.already === true,
        asksRoom: where.asksRoom === true,
      },
      { headers: noStore },
    )
  }

  // ===== 2. Drop an opinion ==================================================
  if (request.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 })
  const text = await request.text()
  if (text.length > MAX_BODY) return Response.json({ error: 'too_long' }, { status: 413 })
  let sent: Sent | null = null
  try {
    sent = JSON.parse(text) as Sent | null
  } catch {
    sent = null
  }
  const code = typeof sent?.code === 'string' ? sent.code.toLowerCase() : ''
  const mood = sent?.mood
  if (!CODE.test(code)) return Response.json({ error: 'unknown' }, { status: 404 })
  if (typeof mood !== 'number' || !Number.isInteger(mood) || mood < 1 || mood > 5)
    return Response.json({ error: 'bad' }, { status: 400 })
  // A note is text or nothing. Characters Postgres cannot hold are dropped.
  // eslint-disable-next-line no-control-regex
  const words = (v: unknown) => (typeof v === 'string' ? v.replace(/\u0000/g, '') : null)
  const answer = await rpc(env, 'opinion_drop', {
    p_code: code,
    p_mood: mood,
    p_note: words(sent?.note)?.slice(0, 2000) ?? null,
    p_room: words(sent?.room)?.slice(0, 40) ?? null,
  })
  const word = typeof answer === 'string' && answer in DROP_STATUS ? answer : 'unknown'
  if (word === 'ok') return Response.json({ ok: true }, { headers: noStore })
  return Response.json({ error: word }, { status: DROP_STATUS[word], headers: noStore })
}
