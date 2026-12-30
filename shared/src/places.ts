// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/places.ts: which screens each job gets: Home's big buttons, along
 * the bottom, and behind the menu icon.
 *
 * Why: Anthony, 2026-12-21 ("the most important thing for me now"): the app
 * is scoped by role, as Rhema's lab and pharmacy are. Whoever signs in sees
 * only the places of their own work, and the menu icon holds fewer things.
 * Admins and managers watch the requests (menu); front desk, kitchen, bar
 * and housekeeping do them (their main buttons). Details and Services are
 * for those who set the venue up or work the desk.
 *
 * One Admin button (Anthony, 2026-12-23): anybody with admin access gets it
 * at the end of the bar, and it holds the team, rooms and prices, the menus,
 * details, services and what was removed. The other places follow the
 * person's job, so an admin who switches to the kitchen sees the kitchen's
 * screens and Admin.
 *
 * Home always has 4 big buttons, for every job: they are part of the design
 * (Anthony, 2026-12-29). The bar (a rail on a computer) always holds 4 or 5, Admin counted, for every
 * job (Anthony, 2026-12-29). The job's own places come first, on both.
 * Where they are too few, both fill up, and the same place may be on Home and
 * on the bar. A new place for a job goes in OWN PLACES
 * below, and by itself pushes a filler off.
 *
 * Never: be the only guard. The database refuses what a job may not do; this
 * decides what is drawn, and the shell sends a job home from a place that is
 * not theirs.
 */
import type { Job } from './access'
import { servesRequests } from './concierge'

export type Place =
  | 'home'
  | 'check-ins'
  | 'in-house'
  | 'rooms'
  | 'tvs'
  | 'gold-list'
  | 'inventory'
  | 'requests'
  | 'menu'
  | 'screens'
  | 'history'
  | 'opinions'
  | 'details'
  | 'team'
  | 'removed'
  | 'services'
  | 'automations'
  | 'admin'
  | 'lock'

export type PlaceInput = {
  kind: 'hotel' | 'restaurant'
  job: Job
  canEdit: boolean
  canDesk: boolean
  seesGuests: boolean
  seesAll: boolean
  canPair: boolean
}

export type Places = { keys: Place[]; bottom: Place[]; menu: Place[] }

// Home's big buttons and the bar's size, for every job (Anthony, 2026-12-29).
export const KEYS = 4
export const BAR_LEAST = 4
export const BAR_MOST = 5
// What may come out from behind the menu icon to fill Home and the bar, first one
// first. Details and Services are opened now and then, so they stay behind.
const EVERYDAY: Place[] = ['menu', 'requests', 'history', 'opinions', 'team']
// Pairing a TV is not everyday work, so it never takes a spot on the bar. It
// does fill Home, before Lock, for somebody given the tick whose job has few
// places of its own (Anthony, 2026-12-30).

export function placesFor(p: PlaceInput): Places {
  const hotel = p.kind === 'hotel'
  const serves = hotel && servesRequests(p.job)
  const kitchenOrBar = p.job === 'kitchen' || p.job === 'bar'
  // A job away from the desk keeps its own screens when it has admin access.
  const backOfHouse = kitchenOrBar || p.job === 'housekeeping' || p.job === 'storekeeper'
  const guestSide = p.seesGuests && !(backOfHouse && p.canEdit)

  // ===== 1. Home's big buttons: the job's OWN, filled up to 4 in part 4 ========
  let own: Place[]
  if (!hotel) own = p.canEdit ? ['menu', 'screens', 'details', 'services'] : ['menu', 'screens']
  else if (guestSide)
    own = [
      ...(serves ? (['requests'] as Place[]) : []),
      'check-ins',
      'in-house',
      'gold-list',
      ...(serves ? [] : ([p.canEdit ? 'tvs' : 'rooms'] as Place[])),
    ]
  // Kitchen, bar, housekeeping and storekeeper never see guests' records.
  // Kitchen and bar get an In house of their own: the guest to order for,
  // and their own sales to that guest only (20261222120000).
  else if (kitchenOrBar)
    own = ['requests', 'in-house', ...(p.job === 'bar' ? (['inventory'] as Place[]) : [])]
  else if (p.job === 'storekeeper') own = ['inventory', 'rooms']
  else own = serves ? ['requests'] : ['rooms']

  // ===== 2. Along the bottom: the job's OWN PLACES, 4 at most and Admin ========
  const all: Place[] = !hotel
    ? ['home', 'menu', 'screens']
    : guestSide
      ? ['home', 'requests', 'rooms', ...(kitchenOrBar ? (['menu'] as Place[]) : [])]
      : ['home', kitchenOrBar ? 'menu' : 'rooms']
  const bottom = all.filter((place) => !own.includes(place))
  bottom.splice(BAR_MOST - 1)
  const ownBar = bottom.filter((place) => place !== 'home')
  if (p.canEdit) bottom.push('admin')

  // ===== 3. Behind the menu icon ===============================================
  // What only admin access may change is in Admin, never here as well.
  const behind: Place[] = [
    ...(hotel && !serves && !guestSide && p.seesAll ? (['requests'] as Place[]) : []),
    // The desk reads the hotel's menus. Kitchen and bar have theirs along the
    // bottom.
    ...(hotel && !p.canEdit && p.job === 'front_desk' ? (['menu'] as Place[]) : []),
    ...(hotel && p.canDesk && !(backOfHouse && p.canEdit) ? (['history'] as Place[]) : []),
    ...(guestSide ? (['opinions'] as Place[]) : []),
    // A plain supervisor reads Details and changes nothing (BUILD A.1).
    ...(!p.canEdit && (p.canDesk || p.job === 'supervisor') ? (['details'] as Place[]) : []),
    ...(!p.canEdit && p.seesAll ? (['team'] as Place[]) : []),
    ...(!p.canEdit && p.canDesk ? (['services'] as Place[]) : []),
    ...(!p.canEdit && p.canPair ? (['tvs'] as Place[]) : []),
  ]

  // ===== 4. Too few: fill them up ==============================================
  // Last come the places anybody at the venue may read, then Lock. A place
  // taken from behind the menu icon leaves it; Lock stays there too.
  const everyday = EVERYDAY.filter((place) => behind.includes(place))
  const anybody: Place[] = hotel ? ['menu', 'requests'] : ['details']
  const daily = EVERYDAY.filter((place) => [...behind, ...anybody].includes(place))
  const keys = fillUp(
    own,
    [...ownBar, ...daily, ...anybody, ...behind.filter((x) => x === 'tvs'), 'lock'],
    KEYS,
  )
  const added = fillUp(
    bottom,
    [...everyday, ...keys.filter((x) => x !== 'tvs'), 'lock'],
    BAR_LEAST,
  ).slice(bottom.length)
  bottom.splice(p.canEdit ? -1 : bottom.length, 0, ...added)
  // Stock is looked at all day by whoever holds it, so it is on the bar as well.
  if (own.includes('inventory') && !bottom.includes('inventory') && bottom.length < BAR_MOST)
    bottom.splice(p.canEdit ? -1 : bottom.length, 0, 'inventory')
  return { keys, bottom, menu: behind.filter((x) => !keys.includes(x) && !bottom.includes(x)) }
}

// The list with fillers added until it holds `size`, no place twice.
function fillUp(list: Place[], fillers: Place[], size: number): Place[] {
  const full = [...list]
  for (const place of fillers) if (full.length < size && !full.includes(place)) full.push(place)
  return full
}
