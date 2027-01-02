// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/link.ts: the two calls the Private Opinions page makes to the Worker
 * (worker/src/opinions.ts), each turned into one plain answer.
 *
 * Why: the page only draws; what each status means lives here.
 *
 * Never: send anything but the code, the face, the note, and the room number if it was
 * asked for and typed.
 */
import type { Mood, VenueKind } from '@amara/shared'

export type Place = { venue: string; kind: VenueKind; already: boolean; asksRoom?: boolean }
export type Found = { kind: 'found'; place: Place } | { kind: 'nowhere' } | { kind: 'offline' }
export type Sent = 'ok' | 'already' | 'nowhere' | 'wait' | 'offline'

// The code from the address: 32 letters and numbers, or nothing.
export function codeFromAddress(search: string): string | null {
  const code = (new URLSearchParams(search).get('c') ?? '').trim().toLowerCase()
  return /^[0-9a-f]{32}$/.test(code) ? code : null
}

export async function findPlace(code: string): Promise<Found> {
  try {
    const res = await fetch(`/api/opinions?c=${code}`, { cache: 'no-store' })
    if (res.status === 404) return { kind: 'nowhere' }
    if (!res.ok) return { kind: 'offline' }
    return { kind: 'found', place: (await res.json()) as Place }
  } catch {
    return { kind: 'offline' }
  }
}

export async function sendOpinion(
  code: string,
  mood: Mood,
  note: string,
  room = '',
): Promise<Sent> {
  try {
    const res = await fetch('/api/opinions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        code,
        mood,
        note: note.trim() || null,
        ...(room.trim() ? { room: room.trim() } : {}),
      }),
    })
    if (res.ok) return 'ok'
    if (res.status === 409) return 'already'
    if (res.status === 404) return 'nowhere'
    if (res.status === 429) return 'wait'
    return 'offline'
  } catch {
    return 'offline'
  }
}
