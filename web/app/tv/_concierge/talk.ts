// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/talk.ts: how the Concierge on the TV talks to the Worker
 * (worker/src/concierge.ts): what it offers in this room (the menu too),
 * asking, and ordering from a department's menu (the kitchen's or the bar's).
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
// A dish the TV may offer: priced, on, this hotel's (tv_concierge).
// Each dish is sold by one department: the kitchen or the bar.
export type Job = 'kitchen' | 'bar'
export type MenuDish = {
  id: string
  section: string
  name: string
  priceMinor: number
  department: Job
}
// A department's own name and the number to dial for it, as the hotel set
// them (staff Menu, Departments).
export type Department = { job: Job; name: string; dial: string | null }
export type Offer = {
  kind: 'hotel' | 'restaurant'
  off: string[]
  guest: boolean
  asks: Ask[]
  menu: MenuDish[]
  departments: Department[]
}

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
      menu: Array.isArray(body.menu)
        ? body.menu.map((d) => ({ ...d, department: d.department === 'bar' ? 'bar' : 'kitchen' }))
        : [],
      departments: Array.isArray(body.departments)
        ? body.departments.filter((d) => d.job === 'kitchen' || d.job === 'bar')
        : [],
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
  if (result === 'ok') return { ok: true, words: `Thank you. ${place} has your order.` }
  if (result === 'asked')
    return {
      ok: false,
      words: `${place} is already preparing your order. For anything more, please call from your room phone.`,
    }
  return { ok: false, words: afterWords(result, 'your order') }
}

export function afterWords(result: string, what: string): string {
  if (result === 'ok') return `Thank you. The team has your request: ${what}.`
  if (result === 'asked') return 'The team already has this request. Thank you for your patience.'
  if (result === 'no_guest') return 'Requests open once a guest is checked in to this room.'
  if (result === 'busy')
    return 'For anything more, please call the front desk from your room phone.'
  if (result === 'sold_out') return 'Something you chose has just run out. Please choose again.'
  if (result === 'off') return 'This is not offered just now. The front desk will gladly help.'
  return 'That did not send. Please try again, or call the front desk.'
}
