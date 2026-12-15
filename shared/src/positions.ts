// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/positions.ts: a manager's title, a supervisor's areas, and who may
 * invite the owner (OPEN.md 46 and 48).
 *
 * Why: Anthony, 2026-12-15. Hotels "used to have Manager one, Manager two,
 * Manager three", so each manager gets a title from a list; "a supervisor
 * is assigned maybe supervisor for Kitchen, Bar, different areas", so a
 * supervisor gets one or more areas. And "Someone who has admin can invite
 * the owner", while the venue has none.
 *
 * The areas say where a supervisor works. What they can see stays the four
 * access ticks: the areas only set where the ticks start, and an admin may
 * change any tick. Kitchen, Bar and Store see what kitchen and bar staff see
 * until those sides are built.
 *
 * Never: be the only guard. The database refuses a title on any job but
 * manager, areas on any job but supervisor, and a second owner
 * (20261215150000_positions.sql).
 */
import type { Job, Ticks } from './access'
import { JOB_WORDS, hasEverything, jobTicks } from './access'

// ===== 1. A manager's title ==================================================
// The usual ones, one tap each. Other is typed.
export const MANAGER_TITLES = [
  'General Manager',
  'Assistant Manager',
  'Front Office Manager',
  'Night Manager',
] as const

// A title tidied as the database does: spaces trimmed, empty means none.
export function tidyTitle(title: string): string | null {
  const t = title.replace(/\s+/g, ' ').trim()
  return t === '' ? null : t
}

// ===== 2. A supervisor's areas ===============================================
export type Area =
  'front_desk' | 'restaurant' | 'kitchen' | 'bar' | 'housekeeping' | 'store' | 'whole'

export const AREA_WORDS: Record<Area, string> = {
  front_desk: 'Front desk',
  restaurant: 'Restaurant',
  kitchen: 'Kitchen',
  bar: 'Bar',
  housekeeping: 'Housekeeping',
  store: 'Store',
  whole: 'Whole venue',
}

// The areas a venue of this kind has, in the order they are offered.
// A restaurant has no front desk or housekeeping.
export function areasFor(kind: 'hotel' | 'restaurant'): Area[] {
  return kind === 'restaurant'
    ? ['whole', 'restaurant', 'kitchen', 'bar', 'store']
    : ['whole', 'front_desk', 'restaurant', 'kitchen', 'bar', 'housekeeping', 'store']
}

// The words for one area at this kind of venue: "Whole hotel".
export function areaWord(area: Area, kind: 'hotel' | 'restaurant'): string {
  return area === 'whole' ? `Whole ${kind}` : AREA_WORDS[area]
}

// Tapping an area: Whole on its own, or any of the others together. The
// last one cannot be taken off, so a supervisor always has an area.
export function toggleArea(now: Area[], area: Area): Area[] {
  if (area === 'whole') return ['whole']
  const rest = now.filter((a) => a !== 'whole')
  if (rest.includes(area)) return rest.length === 1 ? rest : rest.filter((a) => a !== area)
  return [...rest, area]
}

// Where a supervisor's ticks start, from their areas. Whole venue, or none
// (a supervisor from before areas), is a supervisor as before. Front desk
// and Restaurant deal with guests. The rest see the venue, the rooms and
// the menu, as kitchen and bar staff do.
export function areaTicks(areas: Area[]): Ticks {
  if (areas.length === 0 || areas.includes('whole')) return jobTicks('supervisor')
  const guests = areas.includes('front_desk') || areas.includes('restaurant')
  return { desk: false, guests, all: false, admin: false }
}

// ===== 3. How a person's position reads ======================================
export type Position = {
  role: Job
  admin_access: boolean
  title?: string | null
  areas?: Area[] | null
}

// "Night Manager", "Supervisor, Kitchen and Bar", "Supervisor, whole
// hotel", "Front desk, admin access".
export function positionLine(p: Position, kind: 'hotel' | 'restaurant'): string {
  const areas = p.areas ?? []
  let line: string = JOB_WORDS[p.role]
  if (p.role === 'manager' && p.title) line = p.title
  if (p.role === 'supervisor') {
    const words = (areas.length === 0 ? (['whole'] as Area[]) : areas).map((a) =>
      a === 'whole' ? `whole ${kind}` : AREA_WORDS[a],
    )
    const joined =
      words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`
    line = `Supervisor, ${joined}`
  }
  return !hasEverything(p.role) && p.admin_access ? `${line}, admin access` : line
}

// ===== 4. Inviting the owner =================================================
// Anyone with admin access, while nobody on the team is the owner and no
// owner invite is waiting.
export function mayInviteOwner(
  canEdit: boolean,
  members: { role: Job; removed_at: string | null }[],
  waitingInvites: { role: Job }[],
): boolean {
  if (!canEdit) return false
  if (members.some((m) => m.role === 'owner' && !m.removed_at)) return false
  return !waitingInvites.some((i) => i.role === 'owner')
}
