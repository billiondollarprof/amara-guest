// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/menu/departments.ts: a hotel's departments that sell from a menu, the
 * Kitchen and the Bar, each with the name the hotel gives it and the number
 * a guest dials (20261216190000_departments, BOOKINGS-AND-BILLS.md 9).
 *
 * Why: one place for reading and naming them; each function returns the
 * data, or a sentence in plain words.
 *
 * Never: write the table directly. set_department checks admin access and
 * keeps the log.
 */
import type { SupabaseClient } from '@supabase/supabase-js'

export type Job = 'kitchen' | 'bar'

export type Department = {
  job: Job
  name: string
  dial: string | null
  // The hotel lets it take payment for what it sells (20261222120000).
  takes_payment?: boolean
}

type Answer<T> = { data: T; problem: null } | { data: null; problem: string }

// The kitchen first, then the bar, as a guest reads a menu.
const ORDER: Job[] = ['kitchen', 'bar']

function problem(error: { message?: string; code?: string }): string {
  const m = error.message ?? ''
  if (m === 'bad_name') return 'Please give it a name, up to 30 letters.'
  if (m === 'bad_dial') return 'The number to dial is digits only, up to 8.'
  if (m.toLowerCase().includes('fetch') || m.toLowerCase().includes('network'))
    return 'No connection. Check the internet, then try again.'
  if (error.code === '42501') return 'Only someone with admin access can change this.'
  return 'That did not save. Please try again.'
}

export async function listDepartments(
  db: SupabaseClient,
  venueId: string,
): Promise<Answer<Department[]>> {
  const { data, error } = await db
    .from('departments')
    .select('job, name, dial, takes_payment')
    .eq('venue_id', venueId)
  if (error) return { data: null, problem: problem(error) }
  const rows = (data ?? []) as Department[]
  return { data: rows.sort((a, b) => ORDER.indexOf(a.job) - ORDER.indexOf(b.job)), problem: null }
}

export async function setDepartment(
  db: SupabaseClient,
  venueId: string,
  job: Job,
  name: string,
  dial: string,
): Promise<Answer<true>> {
  const { error } = await db.rpc('set_department', {
    p_venue_id: venueId,
    p_job: job,
    p_name: name,
    p_dial: dial,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: true, problem: null }
}

// Whether a department may take payment for what it sells. Admin access only.
export async function setDepartmentPays(
  db: SupabaseClient,
  venueId: string,
  job: Job,
  on: boolean,
): Promise<Answer<true>> {
  const { error } = await db.rpc('set_department_pays', {
    p_venue_id: venueId,
    p_job: job,
    p_on: on,
  })
  if (error) return { data: null, problem: problem(error) }
  return { data: true, problem: null }
}
