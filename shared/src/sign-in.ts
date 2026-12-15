// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * sign-in.ts: which sign in screen a person should see, worked out from
 * plain facts, with no browser and no network.
 *
 * Why: the rules (lock after 15 minutes, sign out after 24 hours, 5 wrong
 * PINs) are easy to get wrong in a screen full of effects. Kept here, they
 * are tested on their own (sign-in.test.ts).
 *
 * Never: decide what a person may see in a venue. RLS in the database does.
 */

export type SignInStatus =
  | 'signed-out' // no session: email, then code
  | 'expired' // a session, but no use for 24 hours: sign out, then email
  | 'needs-pin' // signed in, no PIN yet: choose one
  | 'confirm-email' // PIN locked after 5 wrong tries: email code, then new PIN
  | 'locked' // signed in with a PIN: type it
  | 'ready' // signed in and unlocked

export type PinState = 'none' | 'set' | 'locked'

export type SignInFacts = {
  hasSession: boolean
  pinState: PinState
  lastUse: number // milliseconds; 0 when never used here
  now: number
  unlockedInThisTab: boolean
  lockAfterMs: number
  expireAfterMs: number
}

export function signInStatus(f: SignInFacts): SignInStatus {
  if (!f.hasSession) return 'signed-out'
  // A first sign in has no last use yet; that is not an expired one.
  if (f.lastUse > 0 && f.now - f.lastUse > f.expireAfterMs) return 'expired'
  if (f.pinState === 'none') return 'needs-pin'
  if (f.pinState === 'locked') return 'confirm-email'
  const idle = f.lastUse === 0 || f.now - f.lastUse > f.lockAfterMs
  if (!f.unlockedInThisTab || idle) return 'locked'
  return 'ready'
}

// A typed email, tidied, or null when it cannot be an email address.
export function cleanEmail(typed: string): string | null {
  const email = typed.trim().toLowerCase()
  if (email.length > 254) return null
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : null
}

// Only digits, at most `length` of them (what a code or PIN box keeps).
export function digitsOnly(typed: string, length: number): string {
  return typed.replace(/[^0-9]/g, '').slice(0, length)
}

// ===== Where to go back to after sign in or the PIN =========================
// Only an address on this site that starts with one "/" is kept, and never
// the sign in page itself, so the app can never be sent somewhere else.
export function safeReturn(path: string | null): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return null
  if (path.startsWith('/sign-in')) return null
  return path
}
