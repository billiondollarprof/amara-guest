// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/activity.ts: reads the activity log for Admin, 50 lines at a
 * time, newest first (activity_list, 20261223140000_admin_place.sql).
 *
 * Never: read activity_log directly, or write to it. The function gives no
 * guest's name, and only answers somebody who sees everything.
 */
import { NO_CONNECTION, noConnection } from '@/lib/net'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ActivityLine } from '@amara/shared'

export const ACTIVITY_PAGE = 50

export async function loadActivity(
  db: SupabaseClient,
  venueId: string,
  // Only what this person did, and only what came before this line.
  { person, before }: { person: string | null; before?: number },
): Promise<{ lines: ActivityLine[]; problem: null } | { lines: null; problem: string }> {
  const { data, error } = await db.rpc('activity_list', {
    p_venue_id: venueId,
    p_person: person,
    p_before: before ?? null,
  })
  if (error || !Array.isArray(data))
    return {
      lines: null,
      problem: noConnection(error?.message) ? NO_CONNECTION : 'The activity log did not load.',
    }
  return { lines: data as ActivityLine[], problem: null }
}
