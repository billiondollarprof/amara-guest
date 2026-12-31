// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/offline/waiting.ts: saves on their way to the database. Each is written
 * on this device first, sent, and taken off only when the database has it. With
 * no network it waits here and goes by itself when the network is back.
 *
 * Why: Anthony, 2026-12-31: "saving in the local machine ... and be trying to
 * upload in the background ... whenever network comes, it uploads automatically
 * on its own ... So no data is lost." Begun from the pharmacy's
 * lib/offline/outbox.ts. Better here: every save has a key, and the database
 * does a key once (save_once), so an answer lost on the way is safe to send
 * again without looking for it first.
 *
 * Kept per person, and not wiped at sign out: it goes when that person signs
 * in here again.
 *
 * Never: write a guest's name or phone here, because it is plain words on the
 * device; drop a save the database refused without the person being told; send
 * one as somebody else.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { personHere } from './person'

// ===== 1. Shapes =============================================================
export type SaveAction = 'count' | 'ask' | 'receive'
export type NewSave = {
  venueId: string
  action: SaveAction
  args: Record<string, unknown>
  // What the person reads: "Count of the bar, 5 drinks".
  label: string
  // What the form needs to open again as it was, if this is refused.
  back?: unknown
}
export type Refusal = { message: string; code: string }
export type Waiting = NewSave & { id: string; at: number; refused?: Refusal }
export type Outcome = { kind: 'in' } | { kind: 'waits' } | { kind: 'refused'; error: Refusal }

const CHANGED = 'amara-guest-waiting'
const PATIENCE_MS = 12_000
const DOUBLE_TAP_MS = 30_000
const keyOf = (person: string, id = '') => `amara-guest-waiting:${person}:${id}`

// ===== 2. On this device =====================================================
// One entry each, so two tabs never write over each other's.
export function waitingNow(person = personHere()?.id): Waiting[] {
  const found: Waiting[] = []
  try {
    if (!person) return found
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(keyOf(person))) continue
      const task = JSON.parse(localStorage.getItem(name) ?? 'null') as Waiting | null
      if (task?.id && task.at) found.push(task)
    }
  } catch {
    // Storage blocked: nothing waits here.
  }
  return found.sort((a, b) => a.at - b.at)
}
const tell = () => window.dispatchEvent(new Event(CHANGED))
function write(person: string, task: Waiting): boolean {
  try {
    localStorage.setItem(keyOf(person, task.id), JSON.stringify(task))
    return true
  } catch {
    return false
  }
}
export function dropWaiting(id: string) {
  const person = personHere()?.id
  try {
    if (person) localStorage.removeItem(keyOf(person, id))
  } catch {
    // Nothing was kept.
  }
  tell()
}
// Runs on every change, here or in another tab.
export function onWaiting(run: () => void): () => void {
  const other = (e: StorageEvent) => e.key?.startsWith('amara-guest-waiting:') && run()
  window.addEventListener(CHANGED, run)
  window.addEventListener('storage', other)
  return () => {
    window.removeEventListener(CHANGED, run)
    window.removeEventListener('storage', other)
  }
}

// ===== 3. Send one ===========================================================
// The database's own answer, or null when it gave none. Only words from the
// database itself are a refusal; anything about the connection, the server or
// the sign in means later.
export function refusalOf(error: { message?: string; code?: string }): Refusal | null {
  const code = error.code ?? ''
  const message = error.message ?? ''
  if (!/^[0-9A-Z]{5}$/.test(code) || /^(08|53|57|58|XX)/.test(code)) return null
  if (code === '55P03' || (code.startsWith('40') && message !== 'moved')) return null
  return { message, code }
}

async function send(db: SupabaseClient, person: string, task: Waiting): Promise<Outcome> {
  if (navigator.onLine === false) return { kind: 'waits' }
  // Only as the person who made it, with a sign in the server will take.
  const { data } = await db.auth.getSession()
  if (data.session?.user.id !== person) return { kind: 'waits' }
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), PATIENCE_MS)
  try {
    const { error } = await db
      .rpc('save_once', {
        p_venue_id: task.venueId,
        p_key: task.id,
        p_action: task.action,
        p_args: task.args,
        // How long it waited, not the time: a phone's clock can be wrong.
        p_waited: Math.max(0, Math.round((Date.now() - task.at) / 1000)),
      })
      .abortSignal(stop.signal)
    if (!error) return { kind: 'in' }
    const refused = stop.signal.aborted ? null : refusalOf(error)
    return refused ? { kind: 'refused', error: refused } : { kind: 'waits' }
  } catch {
    return { kind: 'waits' }
  } finally {
    clearTimeout(timer)
  }
}

// ===== 4. Send them all, oldest first ========================================
// The forms still open, each waiting to hear about its own save.
const asking = new Map<string, (outcome: Outcome) => void>()
let sending = false

export async function sendWaiting(db: SupabaseClient): Promise<void> {
  if (sending) return
  sending = true
  const tried = new Set<string>()
  let told = 0
  try {
    for (;;) {
      const person = personHere()?.id
      const task = waitingNow(person).find((t) => !t.refused && !tried.has(t.id))
      if (!person || !task) break
      tried.add(task.id)
      const outcome = await send(db, person, task)
      const form = asking.get(task.id)
      asking.delete(task.id)
      // A refusal is news too: the list on the screen is older than it.
      if (outcome.kind !== 'waits') told++
      // Told "a moment ago" with nobody at the form: it only has to wait.
      const early = outcome.kind === 'refused' && outcome.error.message.startsWith('just_')
      if (outcome.kind === 'in' || (outcome.kind === 'refused' && form)) dropWaiting(task.id)
      else if (outcome.kind === 'refused' && !early) {
        write(person, { ...task, refused: outcome.error })
        tell()
      }
      form?.(outcome)
      // No network for one is no network for the rest.
      if (outcome.kind === 'waits') break
    }
  } finally {
    sending = false
    asking.forEach((form) => form({ kind: 'waits' }))
    asking.clear()
    if (told) window.dispatchEvent(new Event(SENT))
  }
}
// Something that waited is in, or was refused: a screen reads its list again.
const SENT = 'amara-guest-sent'
export function onSent(run: () => void): () => void {
  window.addEventListener(SENT, run)
  return () => window.removeEventListener(SENT, run)
}

// ===== 5. What a form calls ==================================================
export async function saveOrWait(db: SupabaseClient, save: NewSave): Promise<Outcome> {
  const person = personHere()?.id
  const task: Waiting = { ...save, id: crypto.randomUUID(), at: Date.now() }
  if (!person) return { kind: 'refused', error: { message: '', code: '42501' } }
  // The same thing tapped twice with no network, as the database would say it.
  const same = JSON.stringify([save.venueId, save.action, save.args])
  const twice = waitingNow(person).some(
    (t) =>
      !t.refused &&
      task.at - t.at < DOUBLE_TAP_MS &&
      JSON.stringify([t.venueId, t.action, t.args]) === same,
  )
  if (twice) return { kind: 'refused', error: { message: 'just_saved', code: '23505' } }
  // The device would not keep it: send it now, and never say that it waits.
  if (!write(person, task)) {
    const outcome = await send(db, person, task)
    return outcome.kind === 'waits'
      ? { kind: 'refused', error: { message: 'Failed to fetch', code: '' } }
      : outcome
  }
  tell()
  const told = new Promise<Outcome>((done) => asking.set(task.id, done))
  void sendWaiting(db)
  return told
}
