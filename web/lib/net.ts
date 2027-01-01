// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/net.ts: a weak connection. What each browser says when the internet
 * drops; a fetch that quietly asks again for a list, then gives back the copy
 * kept on this device; whether we are waiting for the network now; and the one
 * rule for a screen that checks for news.
 *
 * Why: Anthony, 2026-12-28, on a poor network: "whatever it is currently
 * showing on the screen remains there ... let any refresh be happening in the
 * background". And on his iPhone a red line said "That did not save" where
 * nobody was saving: Chrome says "Failed to fetch", an iPhone "Load failed".
 *
 * Never: send anything that changes something a second time (only a read is
 * asked again); take a good list off the screen because a check failed; hide
 * that the network is gone, or that a list is a copy (useWeakNet: the top bar
 * says so, calmly, with the copy's time).
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { copyName, giveCopy, keepCopy, markSaved } from './offline/copies'

// ===== 1. Was it the connection? =============================================
export const NO_CONNECTION = 'No connection. Check the internet, then try again.'
const DROPPED =
  /fetch|network|load failed|connection (was )?(lost|appears|reset|refused)|timed? ?out|offline/i
export function noConnection(message: string | null | undefined): boolean {
  return DROPPED.test(message ?? '')
}

// A check for news that could not get through says nothing when the screen
// already has its list. With nothing to show, or for any other fault, it does.
export function worthSaying(problem: string | null, hasList: boolean): string | null {
  return hasList && problem === NO_CONNECTION ? null : problem
}

// ===== 2. Are we waiting for the network now? ================================
// copyFrom: when the oldest copy on the screen was read, or null.
export type WeakNet = { copyFrom: number | null }
let weak: WeakNet | null = null
const watching = new Set<() => void>()
function setWeak(next: WeakNet | null) {
  if (weak === next || (weak && next && weak.copyFrom === next.copyFrom)) return
  weak = next
  watching.forEach((tell) => tell())
}
// A connection that hangs never fails, so nothing says it is gone. Whoever
// gave up waiting says so here. Kept for a minute in this tab, because the page
// opened next would otherwise wait all over again; any answer clears it.
const HANGS = 'amara-guest-net-hangs'
function netHangs() {
  try {
    sessionStorage.setItem(HANGS, String(Date.now()))
  } catch {
    // Not kept: the next page waits once more.
  }
}
function hanging(): boolean {
  try {
    return Date.now() - Number(sessionStorage.getItem(HANGS) ?? 0) < 60_000
  } catch {
    return false
  }
}
function answered() {
  setWeak(null)
  try {
    sessionStorage.removeItem(HANGS)
  } catch {
    // Nothing was kept.
  }
}
// No network that we know of, right now.
export function netGone(): boolean {
  return (
    weak !== null || hanging() || (typeof navigator !== 'undefined' && navigator.onLine === false)
  )
}
export function useWeakNet(): WeakNet | null {
  return useSyncExternalStore(
    (tell) => {
      watching.add(tell)
      return () => watching.delete(tell)
    },
    () => weak,
    () => null,
  )
}

// ===== 3. A read, asked for up to three times ================================
// The functions that only read, by name; every other one may change something.
const READS =
  /\/rpc\/(\w+_list|takings|takings_people|guest_arrivals|my_shift_start|rooms_free|room_tvs|booking_states|department_bill|department_guests|my_pin_state|inventory_asks)$/
const WAITS = [700, 2000]

export function isRead(url: string, method: string): boolean {
  if (method === 'GET' || method === 'HEAD') return true
  return method === 'POST' && READS.test(url.split('?')[0] ?? '')
}

async function ask(input: RequestInfo | URL, init: RequestInit | undefined, read: boolean) {
  for (let tries = 0; ; tries++) {
    try {
      const answer = await fetch(input, init)
      answered()
      return answer
    } catch (error) {
      if (init?.signal?.aborted) throw error
      // Known to be gone already: straight to the copy.
      if (tries >= WAITS.length || !read || netGone()) {
        setWeak(weak ?? { copyFrom: null })
        throw error
      }
      await new Promise((done) => setTimeout(done, WAITS[tries]))
    }
  }
}

// A slow network gets this long before the copy is shown. Its answer is
// still kept when it comes, so the next look has it.
// Known to be bad already: much less.
const PATIENCE_MS = 6000
const SHORT_MS = 1500

export async function steadyFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input)
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  const read = isRead(url, method)
  const name = read ? copyName(url, method, init?.body) : null
  const asked = ask(input, init, read)
  if (!name) {
    const answer = await asked
    if (!read && answer.ok && url.includes('/rest/')) markSaved()
    return answer
  }
  const kept = asked.then((answer) => {
    void keepCopy(name, init?.headers, answer.clone())
    return answer
  })
  let timer: ReturnType<typeof setTimeout> | undefined
  const slow = new Promise<null>(
    (done) => (timer = setTimeout(() => done(null), netGone() ? SHORT_MS : PATIENCE_MS)),
  )
  try {
    const answer = await Promise.race([kept, slow])
    if (answer) return answer
  } catch (error) {
    if (init?.signal?.aborted) throw error
  } finally {
    clearTimeout(timer)
  }
  const copy = await giveCopy(name)
  if (!copy) return kept
  // Nobody waits for the answer itself any more.
  kept.catch(() => {})
  setWeak({ copyFrom: Math.min(weak?.copyFrom ?? copy.at, copy.at) })
  return copy.answer
}

// ===== 4. Checking for news, in the background ===============================
// Now, every so often while the screen is looked at, and at once when the
// person comes back to it or the internet does.
export function useNews(load: () => Promise<unknown>, everyMs: number, on = true) {
  const busy = useRef(false)
  useEffect(() => {
    if (!on) return
    // A slow network: never a second check on top of one still waiting.
    const check = async () => {
      if (busy.current || document.visibilityState !== 'visible') return
      busy.current = true
      try {
        await load()
      } finally {
        busy.current = false
      }
    }
    void Promise.resolve().then(load)
    const timer = setInterval(() => void check(), everyMs)
    const back = () => void check()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('online', back)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('online', back)
    }
  }, [load, everyMs, on])
}

// ===== 5. Waiting, but not for ever ==========================================
// For the few questions the app cannot open without (who is this, is the PIN
// right). Nothing for this long is the same as no internet. 'slow' is never
// "it did not happen": the database may still have done it.
const OPENING_MS = 6000
const OPENING_BAD_MS = 3000
export async function within<T>(work: PromiseLike<T>): Promise<T | 'slow'> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<'slow'>(
    (done) => (timer = setTimeout(() => done('slow'), netGone() ? OPENING_BAD_MS : OPENING_MS)),
  )
  try {
    const first = await Promise.race([work, late])
    if (first === 'slow') netHangs()
    return first
  } finally {
    clearTimeout(timer)
  }
}
