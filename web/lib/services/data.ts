// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/services/data.ts: what StellaXafe builds for a venue, and asking for
 * it. A request lands in service_requests for StellaXafe to answer.
 *
 * Why: request 39 (Anthony, 2026-12-14).
 *
 * Never: promise a price or a date here. StellaXafe replies with both.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { VenueKind } from '@/lib/venues/data'

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

export type ServiceKey =
  'booking_website' | 'hotel_website' | 'restaurant_website' | 'something_else'

export type Service = { key: ServiceKey; title: string; line: string }

// ===== 1. What we offer, for a hotel and for a restaurant ===================
export function servicesFor(kind: VenueKind): Service[] {
  const own: Service[] =
    kind === 'hotel'
      ? [
          {
            key: 'booking_website',
            title: 'Your booking website',
            line: 'Guests choose a room and book online, and each booking comes straight into Amara Guest.',
          },
          {
            key: 'hotel_website',
            title: 'Your hotel website',
            line: 'A website in your hotel’s name, with your rooms, pictures and the way to reach you.',
          },
        ]
      : [
          {
            key: 'restaurant_website',
            title: 'Your restaurant website',
            line: 'Your menu online, with ordering food, in your restaurant’s name.',
          },
        ]
  return [
    ...own,
    {
      key: 'something_else',
      title: 'Something else',
      line: 'Tell us what you need and we will tell you what it takes.',
    },
  ]
}

// ===== 2. Asking ==============================================================
export async function askService(
  db: SupabaseClient,
  venueId: string,
  service: ServiceKey,
  note: string,
): Promise<Answer<true>> {
  const { error } = await db
    .from('service_requests')
    .insert({ venue_id: venueId, service, note: note.trim() || null })
  if (!error) return { data: true, problem: null }
  const m = (error.message ?? '').toLowerCase()
  if (error.code === '23505' || m.includes('just_asked'))
    return { data: null, problem: 'We have that request already. We will be in touch.' }
  if (error.code === '42501')
    return {
      data: null,
      problem: 'Only the owner, a manager or a supervisor with admin access can ask for a service.',
    }
  if (m.includes('fetch') || m.includes('network'))
    return { data: null, problem: 'No connection. Check the internet, then try again.' }
  return { data: null, problem: 'That did not send. Please try again.' }
}
