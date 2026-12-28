// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/net.ts: a weak connection. What each browser says when the internet
 * drops; a fetch that quietly asks again for a list; whether we are waiting
 * for the network now; and the one rule for a screen that checks for news.
 *
 * Why: Anthony, 2026-12-28, on a poor network: "whatever it is currently
 * showing on the screen remains there ... let any refresh be happening in the
 * background". And on his iPhone a red line said "That did not save" where
 * nobody was saving: Chrome says "Failed to fetch", an iPhone "Load failed".
 *
 * Never: send anything that changes something a second time (only a read is
 * asked again); take a good list off the screen because a check failed; hide
 * that the network is gone (useWeakNet: the top bar says so, calmly).
 */
import { useEffect, useRef, useSyncExternalStore } from 'react'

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
let weak = false
const watching = new Set<() => void>()
function setWeak(next: boolean) {
  if (weak === next) return
  weak = next
  watching.forEach((tell) => tell())
}
export function useWeakNet(): boolean {
  return useSyncExternalStore(
    (tell) => {
      watching.add(tell)
      return () => watching.delete(tell)
    },
    () => weak,
    () => false,
  )
}

// ===== 3. A read, asked for up to three times ================================
// The functions that only read, by name; every other one may change something.
const READS =
  /\/rpc\/(\w+_list|takings|takings_people|guest_arrivals|my_shift_start|rooms_free|room_tvs|booking_states|department_bill|department_guests|my_pin_state|tv_\w+)$/
const WAITS = [700, 2000]

export function isRead(url: string, method: string): boolean {
  if (method === 'GET' || method === 'HEAD') return true
  return method === 'POST' && READS.test(url.split('?')[0] ?? '')
}

export async function steadyFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input)
  const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
  for (let tries = 0; ; tries++) {
    try {
      const answer = await fetch(input, init)
      setWeak(false)
      return answer
    } catch (error) {
      if (init?.signal?.aborted) throw error
      if (tries >= WAITS.length || !isRead(url, method)) {
        setWeak(true)
        throw error
      }
      await new Promise((done) => setTimeout(done, WAITS[tries]))
    }
  }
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
