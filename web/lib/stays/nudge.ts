// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/stays/nudge.ts: tells a venue's TVs to look again, right after a check
 * in or a check out (BUILD 3.3, worker/src/live.ts).
 *
 * Why: the TV in the room then shows the welcome, or stops showing it, in
 * under a second. The person's own sign in token goes with it, and the
 * Worker checks they work at this venue.
 *
 * Never: wait for it, or show a problem if it fails: the check in has
 * already saved, and the TV asks again on its own within minutes.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export function nudgeTvs(db: SupabaseClient, venueId: string): void {
  void (async () => {
    try {
      const { data } = await db.auth.getSession()
      const token = data.session?.access_token
      if (!token) return
      await fetch('/api/tv/nudge', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ venueId }),
        keepalive: true,
      })
    } catch {
      // Quiet on purpose (see Never).
    }
  })()
}
