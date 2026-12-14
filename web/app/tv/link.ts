// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/link.ts: how the TV page talks to the Worker. Keeps the TV's secret in
 * the TV's own storage and turns every answer into one of four states.
 *
 * Why: the page only draws a state; the rules for asking again (a new code
 * when one runs out, a wait when the Worker says slow down, a fresh start
 * when the secret is unknown) live here, where they can be read in one go.
 *
 * Never: send the secret anywhere but this site's own /api/tv calls, or put
 * it in the address bar.
 */

export const TOKEN_KEY = 'amara-guest-tv-token'

export type TvState =
  | { kind: 'starting' }
  | { kind: 'code'; code: string; expiresAt: string }
  | { kind: 'paired'; venue: string; room: string; roomName: string | null }
  | { kind: 'offline'; retryIn: number }

type Me =
  | { paired: false; code: string | null; expiresAt: string | null }
  | { paired: true; venue: { name: string }; room: { number: string; name: string | null } }

// ===== 1. A new code (and a new secret when the TV has none) =================
async function start(): Promise<TvState> {
  const token = localStorage.getItem(TOKEN_KEY)
  const res = await fetch('/api/tv/pair/start', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(token ? { token } : {}),
  })
  if (res.status === 429) return { kind: 'offline', retryIn: 60 }
  if (!res.ok) return { kind: 'offline', retryIn: 15 }
  const body = (await res.json()) as { token: string; code: string | null; expiresAt: string }
  localStorage.setItem(TOKEN_KEY, body.token)
  if (!body.code) return ask()
  return { kind: 'code', code: body.code, expiresAt: body.expiresAt }
}

// ===== 2. "Which room am I?" ================================================
export async function ask(): Promise<TvState> {
  try {
    const token = localStorage.getItem(TOKEN_KEY)
    if (!token) return await start()
    const res = await fetch('/api/tv/me', {
      headers: { authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
    if (res.status === 401) {
      // The database does not know this secret: start again with a new one.
      localStorage.removeItem(TOKEN_KEY)
      return await start()
    }
    if (res.status === 429) return { kind: 'offline', retryIn: 60 }
    if (!res.ok) return { kind: 'offline', retryIn: 15 }
    const me = (await res.json()) as Me
    if (me.paired)
      return { kind: 'paired', venue: me.venue.name, room: me.room.number, roomName: me.room.name }
    if (!me.code || !me.expiresAt) return await start()
    return { kind: 'code', code: me.code, expiresAt: me.expiresAt }
  } catch {
    return { kind: 'offline', retryIn: 15 }
  }
}

// ===== 3. When to ask again =================================================
// Waiting for staff: every 5 seconds, so the TV changes soon after the code
// is typed. Paired: once a minute, to notice being unpaired.
export function nextAskIn(state: TvState): number {
  if (state.kind === 'offline') return state.retryIn
  if (state.kind === 'paired') return 60
  return 5
}
