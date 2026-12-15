// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * live.ts: the TVs' live line (BUILD 3.3, PLAN.md section 6).
 *
 *   GET  /api/tv/live    a TV opens its line (a WebSocket). Its key travels
 *                        as the second WebSocket protocol, "amara-tv, <key>",
 *                        because a browser cannot add headers to one
 *   POST /api/tv/nudge   staff, after a check in or out: { venueId }, with
 *                        their own sign in token as Authorization: Bearer
 *   nudge()              the booking webhook, after a check in or out
 *
 * Why: each venue has one Durable Object (a tiny always-on room on
 * Cloudflare) holding its TVs' lines. A nudge sends "look" down every line
 * and each TV asks again at once, so a welcome appears in under a second.
 * The line carries no guest data, only the word "look"; the TV still asks
 * the Worker for its state, so a missed word never matters. The object
 * sleeps between words (hibernation) and answers the TVs' "ping" itself
 * without waking, so an idle line costs nothing.
 *
 * Never: put a guest's name, a room or any state on the line; join a TV to
 * a venue but its own; let anybody nudge a venue they do not work at; let
 * a failed nudge fail the check in that caused it.
 */
import { rpc, type DbEnv } from './db'
import { hashToken } from './tv'

export interface LiveEnv extends DbEnv {
  LIVE: DurableObjectNamespace
}

const TOKEN = /^[0-9a-f]{64}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const PROTOCOL = 'amara-tv'
// More lines than any one venue has TVs; past it, the oldest is closed.
const MAX_LINES = 600
const noStore = { 'cache-control': 'no-store' }

// 1. Tells a venue's TVs to look again. Quiet on failure: a check in that
//    went through must not report a problem because a TV was not told.
export async function nudge(env: LiveEnv, venueId: string): Promise<boolean> {
  try {
    const stub = env.LIVE.get(env.LIVE.idFromName(venueId))
    const res = await stub.fetch('https://live.internal/nudge', { method: 'POST' })
    return res.ok
  } catch {
    return false
  }
}

// 2. The key, from "amara-tv, <key>".
export function keyFromProtocols(header: string | null): string | null {
  const parts = (header ?? '').split(',').map((p) => p.trim())
  if (parts.length !== 2 || parts[0] !== PROTOCOL) return null
  return TOKEN.test(parts[1] ?? '') ? (parts[1] as string) : null
}

// 3. The person behind a sign in token, asked of Supabase's sign in service.
async function personOf(env: DbEnv, token: string): Promise<string | null> {
  if (!/^[A-Za-z0-9._-]{20,4000}$/.test(token)) return null
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_SECRET_KEY ?? '', authorization: `Bearer ${token}` },
  })
  if (!res.ok) return null
  const user = (await res.json().catch(() => null)) as { id?: unknown } | null
  return typeof user?.id === 'string' && UUID.test(user.id) ? user.id : null
}

export async function liveRoute(
  request: Request,
  url: URL,
  env: LiveEnv,
): Promise<Response | null> {
  const isLine = url.pathname === '/api/tv/live'
  const isNudge = url.pathname === '/api/tv/nudge'
  if (!isLine && !isNudge) return null
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY || !env.LIVE)
    return Response.json({ error: 'not_set_up' }, { status: 503 })

  // ===== 4. A TV opens its line ==============================================
  if (isLine) {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket')
      return Response.json({ error: 'websocket' }, { status: 426 })
    const key = keyFromProtocols(request.headers.get('sec-websocket-protocol'))
    if (!key) return Response.json({ error: 'unknown' }, { status: 401 })
    const venue = await rpc(env, 'tv_live_venue', { p_token_hash: await hashToken(key) })
    if (typeof venue !== 'string' || !UUID.test(venue))
      return Response.json({ error: 'unknown' }, { status: 401 })
    const stub = env.LIVE.get(env.LIVE.idFromName(venue))
    // Only the upgrade goes on: never the key.
    return stub.fetch('https://live.internal/connect', { headers: { upgrade: 'websocket' } })
  }

  // ===== 5. Staff nudge their venue ==========================================
  if (request.method !== 'POST') return Response.json({ error: 'method' }, { status: 405 })
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  const sent = (await request.json().catch(() => null)) as { venueId?: unknown } | null
  const venueId = typeof sent?.venueId === 'string' ? sent.venueId.toLowerCase() : ''
  if (!UUID.test(venueId)) return Response.json({ error: 'bad_venue' }, { status: 400 })
  const person = await personOf(env, token)
  if (!person) return Response.json({ error: 'unknown' }, { status: 401, headers: noStore })
  const works = await rpc(env, 'tv_nudge_venue', { p_user: person, p_venue: venueId })
  if (works !== true)
    return Response.json({ error: 'not_yours' }, { status: 403, headers: noStore })
  return Response.json({ ok: await nudge(env, venueId) }, { headers: noStore })
}

// 6. The venue's Durable Object: holds the lines, passes on the word.
export class VenueLine {
  constructor(private state: DurableObjectState) {
    // A TV's "ping" is answered without waking the object.
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname
    if (path === '/nudge') {
      let told = 0
      for (const ws of this.state.getWebSockets()) {
        try {
          ws.send('look')
          told++
        } catch {
          // A line that has just gone is skipped.
        }
      }
      return Response.json({ told })
    }
    if (path === '/connect') {
      const open = this.state.getWebSockets()
      if (open.length >= MAX_LINES) open[0]?.close(1013, 'full')
      const pair = new WebSocketPair()
      this.state.acceptWebSocket(pair[1])
      return new Response(null, {
        status: 101,
        webSocket: pair[0],
        headers: { 'sec-websocket-protocol': PROTOCOL },
      })
    }
    return new Response('not found', { status: 404 })
  }

  // The TVs only listen; anything they send but "ping" is ignored.
  async webSocketMessage(): Promise<void> {}

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye')
    } catch {
      // Already closed.
    }
  }
}
