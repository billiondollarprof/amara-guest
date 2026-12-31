// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/offline/person.ts: whose sign in is on this device, read straight from
 * the browser's storage, with or without a network.
 *
 * Why: the saved copies and the waiting saves are kept per person, and the
 * sign in library answers "nobody" while it cannot reach the server.
 *
 * Never: treat this as proof of who somebody is. The database does that.
 */
export const SESSION_KEY = 'amara-guest-auth'

type Kept = { user?: { id?: string; email?: string } } | null

export function personHere(): { id: string; email: string } | null {
  try {
    const kept = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Kept
    return kept?.user?.id ? { id: kept.user.id, email: kept.user.email ?? '' } : null
  } catch {
    return null
  }
}

// What the sign in library reads. After an hour it wants a new token before
// any screen may read, and with no network it tries for half a minute each
// time. While the network is known to be gone, the old one is handed over as
// still good for a minute, so the screen goes straight to the saved copy. The
// server still decides: an old token gets nothing from it.
export function sessionStore(gone: () => boolean) {
  return {
    getItem(key: string): string | null {
      const kept = localStorage.getItem(key)
      if (!kept || key !== SESSION_KEY || !gone()) return kept
      try {
        const session = JSON.parse(kept) as { expires_at?: number }
        const least = Math.floor(Date.now() / 1000) + 150
        if (!session.expires_at || session.expires_at > least) return kept
        return JSON.stringify({ ...session, expires_at: least })
      } catch {
        return kept
      }
    },
    setItem: (key: string, value: string) => localStorage.setItem(key, value),
    removeItem: (key: string) => localStorage.removeItem(key),
  }
}
