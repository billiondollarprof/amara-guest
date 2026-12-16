// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * concierge.ts: the Concierge on a hotel room's TV (BUILD 4.2).
 *
 *   GET  /api/tv/concierge   what the Concierge offers in this room: what
 *                            the hotel switched off, whether anyone is
 *                            staying, and this stay's own requests.
 *                            Bearer token (the TV's secret).
 *   POST /api/tv/ask         { kind, choice }: the guest asks for something
 *                            with the remote. Bearer token.
 *
 * Why: PLAN.md section 7. Nobody is signed in at a TV; the TV's secret says
 * which room it is, and the database decides everything else (tv_ask):
 * the kind and the choice from the fixed list, an open stay in the room,
 * one of each thing waiting, at most 20 an hour.
 *
 * Never: take a room, a venue or free text from the TV; send the secret or
 * its hash back; say more than one plain word about a refusal.
 */
import { rpc, type DbEnv } from './db'
import { hashToken } from './tv'

const TOKEN = /^[A-Za-z0-9_-]{43}$/
const KIND = /^[a-z_]{2,20}$/
const CHOICE = /^[0-9a-z:]{1,5}$/
const noStore = { 'cache-control': 'no-store' }

// What tv_ask's word becomes for the TV: the status, and the word itself.
const STATUS: Record<string, number> = {
  ok: 200,
  asked: 200,
  bad: 400,
  unknown: 401,
  off: 409,
  no_guest: 409,
  busy: 429,
}

export async function conciergeRoute(
  request: Request,
  url: URL,
  env: DbEnv,
): Promise<Response | null> {
  const isOffer = url.pathname === '/api/tv/concierge'
  const isAsk = url.pathname === '/api/tv/ask'
  if (!isOffer && !isAsk) return null
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    return Response.json({ error: 'not_set_up' }, { status: 503 })
  if (request.method !== (isOffer ? 'GET' : 'POST'))
    return Response.json({ error: 'method' }, { status: 405 })
  const token = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!TOKEN.test(token)) return Response.json({ error: 'unknown' }, { status: 401 })
  const hash = await hashToken(token)

  if (isOffer) {
    const offer = (await rpc(env, 'tv_concierge', { p_token_hash: hash })) as Record<
      string,
      unknown
    > | null
    if (!offer || typeof offer !== 'object')
      return Response.json({ error: 'unknown' }, { status: 401 })
    // Only what the TV needs, whatever else the database sends one day.
    return Response.json(
      { kind: offer.kind, off: offer.off, guest: offer.guest, asks: offer.asks },
      { headers: noStore },
    )
  }

  const sent = (await request.json().catch(() => null)) as {
    kind?: unknown
    choice?: unknown
  } | null
  const kind = typeof sent?.kind === 'string' ? sent.kind : ''
  const choice = sent?.choice ?? null
  if (!KIND.test(kind) || (choice !== null && (typeof choice !== 'string' || !CHOICE.test(choice))))
    return Response.json({ result: 'bad' }, { status: 400 })
  const word = await rpc(env, 'tv_ask', { p_token_hash: hash, p_kind: kind, p_choice: choice })
  const result = typeof word === 'string' && word in STATUS ? word : 'bad'
  return Response.json({ result }, { status: STATUS[result], headers: noStore })
}
