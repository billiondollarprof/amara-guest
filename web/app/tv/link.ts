// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/link.ts: how the TV page talks to the Worker. Keeps the TV's secret in
 * the TV's own storage, turns every answer into one of four states, and
 * says when a welcome has been shown.
 *
 * Why: the page only draws a state; the rules for asking again (a new code
 * when one runs out, a wait when the Worker says slow down, a fresh start
 * when the secret is unknown) live here, where they can be read in one go.
 *
 * Never: send the secret anywhere but this site's own /api/tv calls, or put
 * it in the address bar.
 */

import type { AreaKind, PictureLabel, ShowDish } from '@amara/shared'

export const TOKEN_KEY = 'amara-guest-tv-token'

export type TvState =
  | { kind: 'starting' }
  | { kind: 'code'; code: string; expiresAt: string }
  | {
      kind: 'paired'
      venue: string
      room: string
      roomName: string | null
      welcome: Welcome | null
    }
  | { kind: 'offline'; retryIn: number }

// A welcome that is due in this room: shown once, then marked seen.
export type Welcome = { stayId: string; name: string; visit: number }

type Me =
  | { paired: false; code: string | null; expiresAt: string | null }
  | {
      paired: true
      venue: { name: string }
      room: { number: string; name: string | null }
      welcome?: Welcome | null
    }

// A weak network can leave a question hanging for minutes. Give up after 20
// seconds, so the next one is asked.
async function send(path: string, init: RequestInit): Promise<Response> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 20_000)
  try {
    return await fetch(path, { ...init, signal: stop.signal })
  } finally {
    clearTimeout(timer)
  }
}

// What the screen shows after an answer: a check that did not get through
// changes nothing, whatever was there stays (Anthony, 2026-12-28).
export function shownAfter(now: TvState, answer: TvState): TvState {
  const blank = now.kind === 'starting' || now.kind === 'offline'
  return answer.kind === 'offline' && !blank ? now : answer
}

// ===== 1. A new code (and a new secret when the TV has none) =================
async function start(): Promise<TvState> {
  const token = localStorage.getItem(TOKEN_KEY)
  const res = await send('/api/tv/pair/start', {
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
    const res = await send('/api/tv/me', {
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
      return {
        kind: 'paired',
        venue: me.venue.name,
        room: me.room.number,
        roomName: me.room.name,
        welcome: me.welcome ?? null,
      }
    if (!me.code || !me.expiresAt) return await start()
    return { kind: 'code', code: me.code, expiresAt: me.expiresAt }
  } catch {
    return { kind: 'offline', retryIn: 15 }
  }
}

// ===== 3. "I have shown this welcome" =======================================
// The TV also remembers it itself, so a welcome is never shown twice even if
// this call is lost (the network cut as the welcome closed). The next ask
// sends it again until the database has it.
export const SEEN_KEY = 'amara-guest-tv-seen'

export function seenHere(stayId: string): boolean {
  return (localStorage.getItem(SEEN_KEY) ?? '').split(',').includes(stayId)
}

export async function markSeen(stayId: string): Promise<void> {
  // Keep the last few only: one room has one stay at a time.
  const kept = (localStorage.getItem(SEEN_KEY) ?? '').split(',').filter(Boolean)
  if (!kept.includes(stayId)) kept.push(stayId)
  localStorage.setItem(SEEN_KEY, kept.slice(-5).join(','))
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token) return
  try {
    await send('/api/tv/welcome/seen', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ stayId }),
    })
  } catch {
    // Sent again on the next ask (section 2 of page.tsx).
  }
}

// ===== 4. When to ask again =================================================
// Waiting for staff: every 5 seconds, so the TV changes soon after the code
// is typed. Paired: once a minute, to notice being unpaired; every 5 minutes
// while the live line is up, because the line says when to look (live.ts).
export function nextAskIn(state: TvState, live = false): number {
  if (state.kind === 'offline') return state.retryIn
  if (state.kind === 'paired') return live ? 300 : 60
  return 5
}

// ===== 5. "What do I show between welcomes?" =================================
// A restaurant's TV: its menu, and how often to thank the room. A hotel's
// TV gets kind 'hotel' and no dishes (its picture show comes in BUILD 3.2).
export type Show = {
  kind: 'hotel' | 'restaurant'
  thankYouMinutes: number
  currency: string
  // A hotel stay in this room is 24 hours old: show the Private Opinions
  // card. Only a yes or no; older Workers did not send it.
  opinionsDue?: boolean
  // What the QR code carries to /o/: this stay's code (hotel, while the card
  // is due) or this screen's code (restaurant).
  opinionsCode?: string | null
  // The hotel's area this TV is in; null in a guest's room.
  area?: AreaKind | null
  // The venue's own pictures, in its order (BUILD 3.2).
  photos?: { key: string; title: string | null; label?: PictureLabel | null }[]
  // What guests are told: shown small under the welcome, and on its own
  // page of a hotel's loop. Times are "HH:MM"; anything not set is null.
  details?: Details
  dishes: ShowDish[]
}

export type Details = {
  wifiName: string | null
  wifiPassword: string | null
  breakfastFrom: string | null
  breakfastTo: string | null
  // Older Workers did not send lunch and dinner.
  lunchFrom?: string | null
  lunchTo?: string | null
  dinnerFrom?: string | null
  dinnerTo?: string | null
  checkoutTime: string | null
  dial: { number: string; label: string }[]
}

// Null when there is nothing new to show (no secret, the network is down,
// or the TV was unpaired); the page keeps what it last had.
export async function askShow(): Promise<Show | null> {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token) return null
  try {
    const res = await send('/api/tv/show', {
      headers: { authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
    if (!res.ok) return null
    return (await res.json()) as Show
  } catch {
    return null
  }
}
