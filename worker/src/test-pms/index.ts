// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * test-pms/index.ts: a small test booking system, its own Worker on its own
 * address, that sends bookings to the testing hook (BUILD B.4).
 *
 *   GET  /        the page: a booking form and the answers so far
 *   GET  /app.js  the page's script
 *   POST /send    { key, message } sent on to /api/hooks/bookings
 *
 * Why: Anthony, BUILD B.4: "A small test booking system on its own address
 * that sends bookings to B.3 the way a real one would, to prove it works."
 * A real booking system calls the hook from its own server with the key in
 * the Authorization header. This Worker does the same, so the browser never
 * calls the hook itself. It reaches the testing Worker through a service
 * binding (HOOK), because one Worker cannot fetch another on the same
 * account's workers.dev address.
 *
 * Never: point at the live Worker (test-pms/wrangler.jsonc binds testing
 * only); store or log the key or the message; send back anything but the
 * hook's own status and word.
 */
import { PAGE, SCRIPT } from './page'

export interface PmsEnv {
  HOOK: Fetcher
  LIMIT_SEND: RateLimit
}

// 1. What may be sent. The same shape a real booking system sends
//    (supabase/migrations/20261215170100_booking_hook_event.sql, and
//    room_type from 20261216110000_hook_room_type.sql, paid from
//    20261216170100_hook_paid.sql).
const EVENTS = ['booking', 'cancel', 'check_in', 'check_out']
const FIELDS = ['event', 'id', 'name', 'phone', 'room', 'room_type', 'arrives', 'leaves', 'paid']
const KEY = /^agh_[0-9a-f]{64}$/

// 2. Keeps only the fields the hook reads, each a short string.
export function cleanMessage(raw: unknown): Record<string, string> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out: Record<string, string> = {}
  for (const field of FIELDS) {
    const value = (raw as Record<string, unknown>)[field]
    if (typeof value !== 'string') continue
    const text = value.trim().slice(0, 200)
    if (text) out[field] = text
  }
  if (!out.event || !EVENTS.includes(out.event)) return null
  if (!out.id) return null
  return out
}

const PAGE_HEADERS = {
  'cache-control': 'no-store',
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
}

// 3. One send: checked, then passed to the hook as a booking system would.
export async function send(request: Request, env: PmsEnv): Promise<Response> {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
  try {
    const { success } = await env.LIMIT_SEND.limit({ key: ip })
    if (!success) return Response.json({ status: 429, result: 'slow_down' }, { status: 429 })
  } catch {
    // A failed counter must not stop the test.
  }
  let body: { key?: unknown; message?: unknown } = {}
  try {
    body = (await request.json()) as typeof body
  } catch {
    return Response.json({ status: 400, result: 'bad_form' }, { status: 400 })
  }
  const key = typeof body.key === 'string' ? body.key.trim() : ''
  if (!KEY.test(key)) return Response.json({ status: 400, result: 'bad_key' }, { status: 400 })
  const message = cleanMessage(body.message)
  if (!message) return Response.json({ status: 400, result: 'bad_form' }, { status: 400 })

  const answer = await env.HOOK.fetch(
    new Request('https://hook.internal/api/hooks/bookings', {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(message),
    }),
  )
  let word = 'no_answer'
  try {
    const parsed = (await answer.json()) as { result?: unknown; error?: unknown }
    const raw = parsed.result ?? parsed.error
    if (typeof raw === 'string' && /^[a-z_]{1,30}$/.test(raw)) word = raw
  } catch {
    word = 'no_answer'
  }
  return Response.json(
    { status: answer.status, result: word },
    { headers: { 'cache-control': 'no-store' } },
  )
}

// 4. The routes.
export default {
  async fetch(request: Request, env: PmsEnv): Promise<Response> {
    const url = new URL(request.url)
    try {
      if (url.pathname === '/' && request.method === 'GET')
        return new Response(PAGE, {
          headers: { ...PAGE_HEADERS, 'content-type': 'text/html; charset=utf-8' },
        })
      if (url.pathname === '/app.js' && request.method === 'GET')
        return new Response(SCRIPT, {
          headers: { ...PAGE_HEADERS, 'content-type': 'text/javascript; charset=utf-8' },
        })
      if (url.pathname === '/send' && request.method === 'POST') return await send(request, env)
      return new Response('Not found', { status: 404, headers: PAGE_HEADERS })
    } catch {
      return Response.json({ status: 500, result: 'server_error' }, { status: 500 })
    }
  },
}
