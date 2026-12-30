// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/early/kept.ts: the last list each screen loaded, kept in memory so
 * the next screen to need it shows it at once while a fresh copy loads.
 *
 * Why: request 30 (Anthony, 2026-12-14). Rhema keeps the last 7 days'
 * files open; for a hotel the same thing is everyone checked in now, the
 * rooms and the menu. warm.ts loads them as soon as staff sign in.
 *
 * Never: write to the device's storage. This is memory only, so guests'
 * names and phones are gone when the tab closes or staff sign out
 * (forgetKept). Never show a kept list in place of a failed fresh one
 * for long: every screen still loads fresh on open.
 */

const kept = new Map<string, unknown>()

// ===== 1. The key: what it is, and which venue ===============================
export type KeptName =
  'rooms' | 'areas' | 'stays' | 'gold' | 'dishes' | 'types' | 'tvs' | 'payments' | 'charges'
const key = (name: KeptName, venueId: string) => `${venueId}:${name}`

// ===== 2. Read and write =====================================================
export function keptNow<T>(name: KeptName, venueId: string): T | null {
  return (kept.get(key(name, venueId)) as T | undefined) ?? null
}

export function keep<T>(name: KeptName, venueId: string, data: T): T {
  kept.set(key(name, venueId), data)
  return data
}

// Keeps a good answer from a list function and hands it back unchanged.
export function keepAnswer<A extends { data: unknown; problem: string | null }>(
  name: KeptName,
  venueId: string,
  answer: A,
): A {
  if (answer.problem === null) keep(name, venueId, answer.data)
  return answer
}

// ===== 3. Forget it all on sign out ==========================================
export function forgetKept() {
  kept.clear()
}
