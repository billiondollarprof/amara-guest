// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/offline/copies.ts: the last answer to each question a screen asks of the
 * database, kept on this device and given back when the network is gone.
 *
 * Why: Anthony, 2026-12-31: as in the pharmacy, "when they open the app ... it
 * brings all the data that they need", and "most of the things that could have
 * worked offline should also work offline". Kept where every question passes
 * (lib/net.ts), so each screen gets it without a line of its own.
 *
 * Never: keep what is not in the list below (the activity log, takings, the
 * team, opinions, anything removed, the PIN); give back a copy over 24 hours
 * old, or one from before a save made a moment ago; hide that it is a copy
 * (the top bar gives its time).
 */
import { SUPABASE_KEY } from '../auth/config'
import { personHere } from './person'
import { putAway, takeOut } from './store'

const TABLES = [
  'venues',
  'venue_members',
  'rooms',
  'room_types',
  'stays',
  'guests',
  'bookings',
  'dishes',
  'departments',
  'payments',
  'stay_charges',
  'concierge_requests',
]
const FUNCTIONS = [
  'inventory_list',
  'inventory_asks',
  'room_tvs',
  'booking_states',
  'department_bill',
  'department_guests',
]
const KEEP_MS = 24 * 60 * 60 * 1000
const JUST_SAVED_MS = 60 * 1000

type Copy = { at: number; status: number; range: string | null; type: string; body: string }

// ===== 1. Which question is it? ==============================================
// The name to keep it under, or null when it is not one to keep. A time in
// the question ("since 08:12:03") would make every asking a new one, so only
// its day counts.
export function copyName(url: string, method: string, body: unknown): string | null {
  const [path = '', query = ''] = url.split('?')
  const asked = /\/rest\/v1\/(rpc\/)?(\w+)$/.exec(path)
  if (!asked || !(asked[1] ? FUNCTIONS : TABLES).includes(asked[2]!)) return null
  if (!asked[1] && method !== 'GET' && method !== 'HEAD') return null
  if (asked[1] && typeof body !== 'string') return null
  // Lists of removed things.
  if (/archived_at=not\.is\.null/.test(query)) return null
  const words = `${method} ${asked[2]}?${query} ${typeof body === 'string' ? body : ''}`
  return words.replace(/T\d\d(:|%3A)\d\d(:|%3A)\d\d(\.\d+)?(Z|(\+|%2B)00(:|%3A)00)/gi, '')
}

// Asked by a signed in person, not by the app before the sign in is ready.
function byPerson(headers: HeadersInit | undefined): boolean {
  const who = new Headers(headers).get('authorization') ?? ''
  return who !== '' && who !== `Bearer ${SUPABASE_KEY}`
}

// ===== 2. Keep a good answer =================================================
const last = new Map<string, { at: number; body: string }>()
export async function keepCopy(
  name: string,
  headers: HeadersInit | undefined,
  answer: Response,
): Promise<void> {
  const person = personHere()
  if (!person || !answer.ok || !byPerson(headers)) return
  try {
    const body = await answer.text()
    const at = Date.now()
    // A list asked for every few seconds is not written each time.
    const before = last.get(`${person.id} ${name}`)
    if (before && before.body === body && at - before.at < 60_000) return
    last.set(`${person.id} ${name}`, { at, body })
    const copy: Copy = {
      at,
      status: answer.status,
      range: answer.headers.get('content-range'),
      type: answer.headers.get('content-type') ?? 'application/json',
      body,
    }
    await putAway(person.id, name, copy)
  } catch {
    // The answer went to the screen; only the copy is missing.
  }
}

// ===== 3. Give one back ======================================================
let savedAt = 0
// A save got through: for a minute no older list may come back over it.
export function markSaved() {
  savedAt = Date.now()
}
export async function giveCopy(name: string): Promise<{ at: number; answer: Response } | null> {
  const person = personHere()
  if (!person) return null
  const copy = await takeOut<Copy>(person.id, name)
  const now = Date.now()
  if (!copy || now - copy.at > KEEP_MS) return null
  if (copy.at < savedAt && now - savedAt < JUST_SAVED_MS) return null
  const headers = new Headers({ 'content-type': copy.type })
  if (copy.range) headers.set('content-range', copy.range)
  const empty = copy.status === 204 || name.startsWith('HEAD')
  return {
    at: copy.at,
    answer: new Response(empty ? null : copy.body, { status: copy.status, headers }),
  }
}
export function forgetCopies() {
  last.clear()
}
