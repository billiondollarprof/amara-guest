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
 * A place on one of Home's big buttons is not on the bottom bar as well, for
 * every job, and the bar never holds more than 5, Admin counted (Anthony,
 * 2026-12-23).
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
  | 'insights'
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

export type PlaceInput = {
  kind: 'hotel' | 'restaurant'
  job: Job
  canEdit: boolean
  canDesk: boolean
  seesGuests: boolean
  seesAll: boolean
}

export type Places = { keys: Place[]; bottom: Place[]; menu: Place[] }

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

  // ===== 2. Along the bottom, 5 at most =======================================
  const all: Place[] = !hotel
    ? ['home', 'menu', 'screens']
    : guestSide
      ? ['home', 'requests', 'rooms', 'insights']
      : ['home', kitchenOrBar ? 'menu' : 'rooms']
  const bottom = all.filter((place) => !keys.includes(place))
  if (p.canEdit) bottom.push('admin')

  // ===== 3. Behind the menu icon ===============================================
  // What only admin access may change is in Admin, never here as well.
  const menu: Place[] = [
    ...(hotel && !serves && !guestSide && p.seesAll ? (['requests'] as Place[]) : []),
    // The desk reads the hotel's menus. Kitchen and bar have theirs along
    // the bottom.
    ...(hotel && !p.canEdit && p.job === 'front_desk' ? (['menu'] as Place[]) : []),
    ...(hotel && p.canDesk && !(backOfHouse && p.canEdit) ? (['history'] as Place[]) : []),
    ...(guestSide ? (['opinions'] as Place[]) : []),
    // A plain supervisor reads Details and changes nothing (BUILD A.1).
    ...(!p.canEdit && (p.canDesk || p.job === 'supervisor') ? (['details'] as Place[]) : []),
    ...(!p.canEdit && p.seesAll ? (['team'] as Place[]) : []),
    ...(!p.canEdit && p.canDesk ? (['services'] as Place[]) : []),
  ]
  return { keys, bottom, menu }
}
