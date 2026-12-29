// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/_order/talk.ts: how the Concierge on a guest's phone talks to the Worker
 * (worker/src/guest.ts): what this stay is offered, asking, and ordering.
 *
 * Why: the screens only draw; what each answer means lives here. The words
 * are the TV's (lib/concierge/offer.ts), but for a stay that has ended.
 *
 * Never: send anything but the code, a kind, a choice, dish ids and counts.
 */
import { requestWords } from '@amara/shared'
import {
  afterWords,
  orderWordsAfter,
  readOfferBody,
  type Offer,
} from '../../../lib/concierge/offer'
import { steadyFetch } from '../../../lib/net'

export type GuestOffer = Offer & { venue: string; room: string; currency: string }
// closed: the guest has checked out, or the code is not a hotel stay's.
// offline: could not be read just now; keep what is on the screen.
export type Read = GuestOffer | 'closed' | 'offline'
export type Sent = { ok: boolean; words: string }

const ENDED = 'Your stay has ended, so ordering is closed. Thank you for staying with us.'
const UNSENT = 'That did not send. Please check your connection and try again.'

export async function readGuestOffer(code: string): Promise<Read> {
  try {
    const res = await steadyFetch(`/api/guest?c=${code}`, { cache: 'no-store' })
    if (res.status === 404) return 'closed'
    if (!res.ok) return 'offline'
    const body = (await res.json()) as Partial<GuestOffer>
    return {
      ...readOfferBody(body),
      venue: String(body.venue ?? ''),
      room: String(body.room ?? ''),
      currency: String(body.currency ?? 'NGN'),
    }
  } catch {
    return 'offline'
  }
}

async function send(what: 'ask' | 'order', body: object): Promise<string> {
  try {
    const res = await steadyFetch(`/api/guest/${what}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    const said = (await res.json().catch(() => null)) as { result?: string } | null
    return said?.result ?? 'failed'
  } catch {
    return 'failed'
  }
}
function answer(result: string, words: string): Sent {
  if (result === 'no_guest' || result === 'unknown') return { ok: false, words: ENDED }
  return { ok: result === 'ok', words: result === 'failed' ? UNSENT : words }
}

export async function sendGuestAsk(
  code: string,
  kind: string,
  choice: string | null,
): Promise<Sent> {
  const result = await send('ask', { code, kind, choice })
  return answer(result, afterWords(result, requestWords(kind, choice).toLowerCase()))
}

export async function sendGuestOrder(
  code: string,
  items: { dish: string; qty: number }[],
  place: string,
): Promise<Sent> {
  const result = await send('order', { code, items })
  return answer(result, orderWordsAfter(result, place))
}
