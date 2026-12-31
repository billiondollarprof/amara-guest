// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/auth/client.ts: the one Supabase connection the browser uses.
 *
 * Why: one connection, made once, so the session is refreshed in one place.
 * It also picks up a session from the link in the sign in email, which is
 * how sign in works until our own email sender shows the code.
 *
 * Never: create a connection with the secret key.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { netGone, steadyFetch } from '@/lib/net'
import { SESSION_KEY, sessionStore } from '@/lib/offline/person'
import { SUPABASE_KEY, SUPABASE_URL, isConfigured } from './config'

let client: SupabaseClient | null = null

// The connection, or null in a build that has no Supabase address.
export function supabase(): SupabaseClient | null {
  if (!isConfigured) return null
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_KEY, {
      // A dropped connection is asked again before any screen says so.
      global: { fetch: steadyFetch },
      auth: {
        storageKey: SESSION_KEY,
        // The build has no browser storage to read.
        ...(typeof window === 'undefined' ? {} : { storage: sessionStore(netGone) }),
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: 'implicit',
      },
    })
  }
  return client
}
