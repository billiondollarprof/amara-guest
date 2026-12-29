// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * guest.ts: the Concierge on a hotel guest's own phone, opened by scanning
 * the QR code on the TV (REVIEW-2026-12-23.md section 22).
 *
 *   GET  /api/guest?c=CODE   what the Concierge offers this stay: the menus,
 *                            what the hotel switched off, this stay's own
 *                            requests, the hotel's name and the room number.
 *                            404 when the code leads nowhere, or the guest
 *                            has checked out.
 *   POST /api/guest/ask      { code, kind, choice }: asks for something.
 *   POST /api/guest/order    { code, items: [{ dish, qty }] }: orders.
 *
 * Why: the guest is not signed in. The stay's own long random code, the one
 * Private Opinions already uses, says which stay it is, and the database
 * decides the rest by the TV's own rules (20261229090000_phone_orders.sql).
 *
 * Never: send back a guest's name, phone or bill; take a room, a hotel, a
 * price or free text from the phone; pass on a code that is not well formed.
 */
import { askSent, orderItems, plainOffer, wordAnswer } from './concierge'
import { rpc, type DbEnv } from './db'

const CODE = /^[0-9a-f]{32}$/
// 20 dishes with their ids and counts are under 2,000 letters.
const MAX_BODY = 8000
// What a phone sends; checked field by field, as it may be anything.
type Sent = { code?: unknown; items?: unknown }

export async function guestRoute(request: Request, url: URL, env: DbEnv): Promise<Response | null> {
  const isOffer = url.pathname === '/api/guest'
  const isAsk = url.pathname === '/api/guest/ask'
  if (!isOffer && !isAsk && url.pathname !== '/api/guest/order') return null
  if (!env.SUPABASE_URL || !env.SUPABASE_SECRET_KEY)
    return Response.json({ error: 'not_set_up' }, { status: 503 })
  if (request.method !== (isOffer ? 'GET' : 'POST'))
    return Response.json({ error: 'method' }, { status: 405 })

  // ===== 1. What the Concierge offers ========================================
  if (isOffer) {
    const code = (url.searchParams.get('c') ?? '').toLowerCase()
    const offer = CODE.test(code) ? await rpc(env, 'guest_concierge', { p_code: code }) : null
    if (!offer || typeof offer !== 'object')
      return Response.json({ error: 'unknown' }, { status: 404 })
    const { venue, room, currency } = offer as Record<string, unknown>
    return Response.json(
      { ...plainOffer(offer as Record<string, unknown>), venue, room, currency },
      { headers: { 'cache-control': 'no-store' } },
    )
  }

  // ===== 2. Asking and ordering ==============================================
  const text = await request.text()
  if (text.length > MAX_BODY) return Response.json({ result: 'bad' }, { status: 413 })
  let sent: Sent | null = null
  try {
    sent = JSON.parse(text) as Sent | null
  } catch {
    sent = null
  }
  const code = typeof sent?.code === 'string' ? sent.code.toLowerCase() : ''
  if (!CODE.test(code)) return wordAnswer('unknown')
  if (isAsk) {
    const ask = askSent(sent)
    if (!ask) return wordAnswer('bad')
    return wordAnswer(
      await rpc(env, 'guest_ask', { p_code: code, p_kind: ask.kind, p_choice: ask.choice }),
    )
  }
  const items = orderItems(sent?.items)
  if (!items) return wordAnswer('bad')
  return wordAnswer(await rpc(env, 'guest_order', { p_code: code, p_items: items }))
}
