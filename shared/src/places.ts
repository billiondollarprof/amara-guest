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
 * The bar (a rail on a computer) always holds 4 or 5, Admin counted, for every
 * job (Anthony, 2026-12-29). The job's own places come first. If they are not
 * 4, the bar takes the everyday ones from behind the menu icon, then repeats
 * Home's big buttons, then Lock. A new place for a job goes in OWN PLACES
 * below, and by itself pushes the repeated button off the bar.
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
}

export type Places = { keys: Place[]; bottom: Place[]; menu: Place[] }

// The bar's size, for every job (Anthony, 2026-12-29).
export const BAR_LEAST = 4
export const BAR_MOST = 5
// What may come out from behind the menu icon to fill the bar, first one
// first. Details and Services are opened now and then, so they stay behind.
const EVERYDAY: Place[] = ['requests', 'menu', 'history', 'opinions', 'team']

export function placesFor(p: PlaceInput): Places {
  const hotel = p.kind === 'hotel'
  const serves = hotel && servesRequests(p.job)
  const kitchenOrBar = p.job === 'kitchen' || p.job === 'bar'
  // A job away from the desk keeps its own screens when it has admin access.
  const backOfHouse = kitchenOrBar || p.job === 'housekeeping' || p.job === 'storekeeper'
  const guestSide = p.seesGuests && !(backOfHouse && p.canEdit)

  // ===== 1. Home's big buttons, 4 at most =====================================
  let keys: Place[]
  if (!hotel) keys = p.canEdit ? ['menu', 'screens', 'details', 'services'] : ['menu', 'screens']
  else if (guestSide)
    keys = [
      ...(serves ? (['requests'] as Place[]) : []),
      'check-ins',
      'in-house',
      'gold-list',
      ...(serves ? [] : ([p.canEdit ? 'tvs' : 'rooms'] as Place[])),
    ]
  // Kitchen, bar, housekeeping and storekeeper never see guests' records.
  // Kitchen and bar get an In house of their own: the guest to order for,
  // and their own sales to that guest only (20261222120000).
  else if (kitchenOrBar) keys = ['requests', 'in-house']
  else keys = serves ? ['requests'] : ['rooms']

  // ===== 2. Along the bottom: the job's OWN PLACES, 4 at most and Admin ========
  const all: Place[] = !hotel
    ? ['home', 'menu', 'screens']
    : guestSide
      ? ['home', 'requests', 'rooms', ...(kitchenOrBar ? (['menu'] as Place[]) : [])]
      : ['home', kitchenOrBar ? 'menu' : 'rooms']
  const bottom = all.filter((place) => !keys.includes(place))
  bottom.splice(BAR_MOST - 1)
  if (p.canEdit) bottom.push('admin')

  // ===== 3. Behind the menu icon ===============================================
  // What only admin access may change is in Admin, never here as well.
  const behind: Place[] = [
    ...(hotel && !serves && !guestSide && p.seesAll ? (['requests'] as Place[]) : []),
    // The desk reads the hotel's menus. So does whoever has neither guests nor
    // requests to look after: the storekeeper, to know what is sold. Kitchen
    // and bar have theirs along the bottom.
    ...(hotel && !p.canEdit && (p.job === 'front_desk' || (!guestSide && !serves))
      ? (['menu'] as Place[])
      : []),
    ...(hotel && p.canDesk && !(backOfHouse && p.canEdit) ? (['history'] as Place[]) : []),
    ...(guestSide ? (['opinions'] as Place[]) : []),
    // A plain supervisor reads Details and changes nothing (BUILD A.1).
    ...(!p.canEdit && (p.canDesk || p.job === 'supervisor') ? (['details'] as Place[]) : []),
    ...(!p.canEdit && p.seesAll ? (['team'] as Place[]) : []),
    ...(!p.canEdit && p.canDesk ? (['services'] as Place[]) : []),
  ]

  // ===== 4. Fewer than 4 along the bottom: fill it up ==========================
  // A place taken from behind the menu icon leaves it; Lock stays there too.
  const spare: Place[] = [...EVERYDAY.filter((place) => behind.includes(place)), ...keys, 'lock']
  const fill = spare.slice(0, Math.max(0, BAR_LEAST - bottom.length))
  bottom.splice(p.canEdit ? -1 : bottom.length, 0, ...fill)
  return { keys, bottom, menu: behind.filter((place) => !fill.includes(place)) }
}
