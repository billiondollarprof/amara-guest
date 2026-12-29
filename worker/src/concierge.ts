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
 *   POST /api/tv/order       { items: [{ dish, qty }] }: the guest orders
 *                            room service from the menu (HOTEL-OPS.md item
 *                            4). Dish ids and counts only. Bearer token.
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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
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
  sold_out: 409,
}

// An order as the database takes it, rebuilt from only the two fields, or
// null when anything is off: 1 to 20 lines, a dish id and a whole count of 1
// to 20 each.
export function orderItems(sent: unknown): { dish: string; qty: number }[] | null {
  if (!Array.isArray(sent) || sent.length < 1 || sent.length > 20) return null
  const items: { dish: string; qty: number }[] = []
  for (const line of sent) {
    const dish = (line as { dish?: unknown } | null)?.dish
    const qty = (line as { qty?: unknown } | null)?.qty
    if (typeof dish !== 'string' || !UUID.test(dish)) return null
    if (typeof qty !== 'number' || !Number.isInteger(qty) || qty < 1 || qty > 20) return null
    items.push({ dish, qty })
  }
  return items
}

// The database's word as an answer; anything else is a plain "bad".
export function wordAnswer(word: unknown): Response {
  const result = typeof word === 'string' && Object.hasOwn(STATUS, word) ? word : 'bad'
  return Response.json({ result }, { status: STATUS[result], headers: noStore })
}

// Only what a Concierge needs, whatever else the database sends one day.
export function plainOffer(offer: Record<string, unknown>) {
  return {
    kind: offer.kind,
    off: offer.off,
    guest: offer.guest,
    asks: offer.asks,
    menu: Array.isArray(offer.menu) ? offer.menu : [],
    departments: Array.isArray(offer.departments) ? offer.departments : [],
  }
}

// A thing asked for: a kind and a choice of the right shape, or null.
export function askSent(sent: unknown): { kind: string; choice: string | null } | null {
  const { kind, choice = null } = (sent ?? {}) as { kind?: unknown; choice?: unknown }
  if (typeof kind !== 'string' || !KIND.test(kind)) return null
  if (choice !== null && (typeof choice !== 'string' || !CHOICE.test(choice))) return null
  return { kind, choice }
}

export async function conciergeRoute(
  request: Request,
  url: URL,
  env: DbEnv,
): Promise<Response | null> {
  const isOffer = url.pathname === '/api/tv/concierge'
  const isAsk = url.pathname === '/api/tv/ask'
  const isOrder = url.pathname === '/api/tv/order'
  if (!isOffer && !isAsk && !isOrder) return null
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
    // "code" is for the QR code beside the buttons: this stay's own.
    const code = typeof offer.code === 'string' ? offer.code : null
    return Response.json({ ...plainOffer(offer), code }, { headers: noStore })
  }

  if (isOrder) {
    const body = (await request.json().catch(() => null)) as { items?: unknown } | null
    const items = orderItems(body?.items)
    if (!items) return Response.json({ result: 'bad' }, { status: 400 })
    return wordAnswer(await rpc(env, 'tv_order', { p_token_hash: hash, p_items: items }))
  }

  const sent = askSent(await request.json().catch(() => null))
  if (!sent) return Response.json({ result: 'bad' }, { status: 400 })
  return wordAnswer(
    await rpc(env, 'tv_ask', { p_token_hash: hash, p_kind: sent.kind, p_choice: sent.choice }),
  )
}
