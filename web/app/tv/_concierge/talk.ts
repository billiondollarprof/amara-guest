// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/talk.ts: how the Concierge on the TV talks to the Worker
 * (worker/src/concierge.ts): what it offers in this room (the menu too),
 * asking, and ordering from a department's menu (the kitchen's or the bar's).
 *
 * Why: the panel only draws. The words a guest reads after pressing OK are
 * in lib/concierge/offer.ts, shared with the guest's phone.
 *
 * Never: send anything but a kind and a choice from shared/concierge.ts;
 * send the TV's secret anywhere but this site's own /api/tv calls.
 */
import { requestWords } from '@amara/shared'
import {
  afterWords,
  orderWordsAfter,
  readOfferBody,
  type Offer,
} from '../../../lib/concierge/offer'
import { TOKEN_KEY } from '../link'

// Null code: nobody is staying, so there is nothing for a phone to open.
export type TvOffer = Offer & { code: string | null }

// ===== 1. What the Concierge offers in this room ==============================
// Null when it cannot be read just now; the panel keeps what it had.
export async function readOffer(): Promise<TvOffer | null> {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token) return null
  try {
    const res = await fetch('/api/tv/concierge', {
      headers: { authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const body = (await res.json()) as Partial<TvOffer>
    return { ...readOfferBody(body), code: typeof body.code === 'string' ? body.code : null }
  } catch {
    return null
  }
}

// ===== 2. Asking, and the words the guest reads after =========================
export type Sent = { ok: boolean; words: string }

export async function sendAsk(kind: string, choice: string | null): Promise<Sent> {
  const token = localStorage.getItem(TOKEN_KEY)
  const what = requestWords(kind, choice).toLowerCase()
  let result = 'failed'
  try {
    const res = await fetch('/api/tv/ask', {
      method: 'POST',
      headers: { authorization: `Bearer ${token ?? ''}`, 'content-type': 'application/json' },
      body: JSON.stringify({ kind, choice }),
    })
    result =
      ((await res.json().catch(() => null)) as { result?: string } | null)?.result ?? 'failed'
  } catch {
    // No connection: said below.
  }
  return { ok: result === 'ok' || result === 'asked', words: afterWords(result, what) }
}

// An order from one department's menu: dish ids and counts only; the price
// is the menu's. `place` is the department's name, for the words after.
export async function sendOrder(
  items: { dish: string; qty: number }[],
  place: string,
): Promise<Sent> {
  const token = localStorage.getItem(TOKEN_KEY)
  let result = 'failed'
  try {
    const res = await fetch('/api/tv/order', {
      method: 'POST',
      headers: { authorization: `Bearer ${token ?? ''}`, 'content-type': 'application/json' },
      body: JSON.stringify({ items }),
    })
    result =
      ((await res.json().catch(() => null)) as { result?: string } | null)?.result ?? 'failed'
  } catch {
    // No connection: said below.
  }
  return { ok: result === 'ok', words: orderWordsAfter(result, place) }
}
