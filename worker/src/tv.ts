// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv.ts: the calls a room's TV makes.
 *
 *   POST /api/tv/pair/start     "give me a code". The TV sends its secret if
 *                               it has one; a new TV gets a new secret back.
 *   GET  /api/tv/me             "which room am I, and is a welcome due?",
 *                               with the secret as a Bearer token.
 *   POST /api/tv/welcome/seen   "I have shown this stay's welcome", so it
 *                               never shows twice. Bearer token, { stayId }.
 *   GET  /api/tv/show           "what do I show between welcomes?": the
 *                               venue's kind, the thank-you interval, and a
 *                               restaurant's dishes. Bearer token.
 *
 * Why: a TV has nobody signed in at it. It holds a long random secret, and
 * the database keeps only its SHA-256 hash, so a copy of the database never
 * opens a TV. Staff type the code on a room (the app calls pair_tv itself);
 * the TV learns its room on the next /api/tv/me.
 *
 * Never: send the secret key or the token hash to the caller, accept a
 * room from the TV, or say why a token was refused beyond "unknown". A
 * guest's name reaches the TV only while their welcome is due (tv_now).
 */

// ===== 1. What this needs from the Worker's settings =========================
export interface TvEnv {
  SUPABASE_URL?: string
  SUPABASE_SECRET_KEY?: string
}

const TOKEN = /^[A-Za-z0-9_-]{43}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// ===== 2. Secrets and their hashes ===========================================
export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

// ===== 3. Calling the database as the Worker =================================
async function rpc(env: TvEnv, name: string, args: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_SECRET_KEY ?? '', 'content-type': 'application/json' },
    body: JSON.stringify(args),
  })
  if (!res.ok) throw new Error(`rpc ${name} ${res.status}`)
  return res.json()
}

const first = (rows: unknown): Record<string, unknown> | undefined =>
  Array.isArray(rows) ? (rows[0] as Record<string, unknown> | undefined) : undefined

const noStore = { 'cache-control': 'no-store' }

// ===== 4. The routes =========================================================
export async function tvRoute(request: Request, url: URL, env: TvEnv): Promise<Response | null> {
  const isStart = url.pathname === '/api/tv/pair/start'
  const isMe = url.pathname === '/api/tv/me'
  const isSeen = url.pathname === '/api/tv/welcome/seen'
  const isShow = url.pathname === '/api/tv/show'
  if (!isStart && !isMe && !isSeen && !isShow) return null
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    return Response.json({ error: 'not_set_up' }, { status: 503 })

  if (isStart) {
    if (request.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 })
    // A TV that already has a secret keeps it; anything else gets a new one.
    const sent = (await request.json().catch(() => null)) as { token?: unknown } | null
    const token =
      typeof sent?.token === 'string' && TOKEN.test(sent.token) ? sent.token : newToken()
    const row = first(await rpc(env, 'tv_start', { p_token_hash: await hashToken(token) }))
    return Response.json(
      { token, code: row?.code ?? null, expiresAt: row?.expires_at ?? null, paired: !!row?.paired },
      { headers: noStore },
    )
  }

  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')

  if (isSeen) {
    if (request.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 })
    if (!TOKEN.test(token)) return Response.json({ error: 'unknown' }, { status: 401 })
    const sent = (await request.json().catch(() => null)) as { stayId?: unknown } | null
    const stayId = typeof sent?.stayId === 'string' ? sent.stayId.toLowerCase() : ''
    if (!UUID.test(stayId)) return Response.json({ error: 'bad_stay' }, { status: 400 })
    const marked = await rpc(env, 'tv_welcome_seen', {
      p_token_hash: await hashToken(token),
      p_stay_id: stayId,
    })
    return Response.json({ ok: marked === true }, { headers: noStore })
  }

  if (request.method !== 'GET') return Response.json({ error: 'method' }, { status: 405 })
  if (!TOKEN.test(token)) return Response.json({ error: 'unknown' }, { status: 401 })

  if (isShow) {
    // Null for an unknown or unpaired TV: it has nothing to show yet.
    const show = await rpc(env, 'tv_show', { p_token_hash: await hashToken(token) })
    if (!show || typeof show !== 'object')
      return Response.json({ error: 'unknown' }, { status: 401 })
    return Response.json(show, { headers: noStore })
  }

  const row = first(await rpc(env, 'tv_now', { p_token_hash: await hashToken(token) }))
  if (!row) return Response.json({ error: 'unknown' }, { status: 401 })
  if (!row.paired)
    return Response.json(
      { paired: false, code: row.code ?? null, expiresAt: row.code_expires_at ?? null },
      { headers: noStore },
    )
  return Response.json(
    {
      paired: true,
      venue: { name: row.venue_name },
      room: { number: row.room_number, name: row.room_name ?? null },
      welcome: row.welcome_stay_id
        ? {
            stayId: row.welcome_stay_id,
            name: row.welcome_name ?? '',
            visit: Number(row.welcome_visit) || 1,
          }
        : null,
    },
    { headers: noStore },
  )
}
