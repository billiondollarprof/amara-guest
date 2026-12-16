// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/talk.ts: how the Concierge on the TV talks to the Worker
 * (worker/src/concierge.ts): what it offers in this room, and asking.
 *
 * Why: the panel only draws. The words a guest reads after pressing OK
 * live here, one per answer from the database, so none of them promises a
 * time the hotel has not agreed to.
 *
 * Never: send anything but a kind and a choice from shared/concierge.ts;
 * send the TV's secret anywhere but this site's own /api/tv calls.
 */
import { requestWords } from '@amara/shared'
import { TOKEN_KEY } from '../link'

export type Ask = { kind: string; choice: string | null; askedAt: string; doneAt: string | null }
export type Offer = { kind: 'hotel' | 'restaurant'; off: string[]; guest: boolean; asks: Ask[] }

// ===== 1. What the Concierge offers in this room ==============================
// Null when it cannot be read just now; the panel keeps what it had.
export async function readOffer(): Promise<Offer | null> {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token) return null
  try {
    const res = await fetch('/api/tv/concierge', {
      headers: { authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
    if (!res.ok) return null
    const body = (await res.json()) as Partial<Offer>
    return {
      kind: body.kind === 'restaurant' ? 'restaurant' : 'hotel',
      off: Array.isArray(body.off) ? body.off : [],
      guest: body.guest === true,
      asks: Array.isArray(body.asks) ? body.asks : [],
    }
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

export function afterWords(result: string, what: string): string {
  if (result === 'ok') return `Thank you. The team has your request: ${what}.`
  if (result === 'asked') return 'The team already has this request. Thank you for your patience.'
  if (result === 'no_guest') return 'Requests open once a guest is checked in to this room.'
  if (result === 'busy')
    return 'For anything more, please call the front desk from your room phone.'
  if (result === 'off') return 'This is not offered just now. The front desk will gladly help.'
  return 'That did not send. Please try again, or call the front desk.'
}
