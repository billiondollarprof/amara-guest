// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/places.ts: which screens each job gets, along the bottom and behind
 * the menu icon.
 *
 * Why: Anthony, 2026-12-21 ("the most important thing for me now"): the app
 * is scoped by role, as Rhema's lab and pharmacy are. Whoever signs in sees
 * only the places of their own work, and the menu icon holds fewer things.
 * Admins and managers watch the requests (menu); front desk, kitchen, bar
 * and housekeeping do them (their main buttons). Details and Services are
 * for those who set the venue up or work the desk.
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

export type PlaceInput = {
  kind: 'hotel' | 'restaurant'
  job: Job
  canEdit: boolean
  canDesk: boolean
  seesGuests: boolean
  seesAll: boolean
}

export function placesFor(p: PlaceInput): { bottom: Place[]; menu: Place[] } {
  const hotel = p.kind === 'hotel'
  const serves = hotel && servesRequests(p.job)
  const kitchenOrBar = p.job === 'kitchen' || p.job === 'bar'

  // ===== 1. Along the bottom ==================================================
  let bottom: Place[]
  if (!hotel) bottom = ['home', 'menu', 'screens']
  else if (p.seesGuests) bottom = ['home', 'check-ins', 'in-house', 'rooms', 'gold-list']
  else {
    // Kitchen, bar, housekeeping and storekeeper never see guests' records.
    // Kitchen and bar get an In house of their own: the guest to order for,
    // and their own sales to that guest only (20261222120000).
    bottom = [
      'home',
      ...(serves ? (['requests'] as Place[]) : []),
      ...(kitchenOrBar ? (['in-house', 'menu'] as Place[]) : []),
      ...(!kitchenOrBar ? (['rooms'] as Place[]) : []),
    ]
  }

  // ===== 2. Behind the menu icon ===============================================
  const setsUp = p.canEdit || p.canDesk
  const menu: Place[] = [
    // Those who do the requests have them as a main button; the rest watch.
    ...(hotel && !serves && (p.seesGuests || p.seesAll) ? (['requests'] as Place[]) : []),
    // The hotel's menus: set by admin access, read by the desk. Kitchen and
    // bar have theirs along the bottom.
    ...(hotel && !kitchenOrBar && (p.canEdit || p.job === 'front_desk')
      ? (['menu'] as Place[])
      : []),
    ...(hotel && p.canDesk ? (['history'] as Place[]) : []),
    ...(p.seesGuests ? (['opinions'] as Place[]) : []),
    // A plain supervisor reads Details and changes nothing (BUILD A.1).
    ...(setsUp || p.job === 'supervisor' ? (['details'] as Place[]) : []),
    ...(p.seesAll ? (['team'] as Place[]) : []),
    ...(p.canEdit ? (['removed'] as Place[]) : []),
    ...(setsUp ? (['services'] as Place[]) : []),
    ...(p.canEdit ? (['automations'] as Place[]) : []),
  ]
  return { bottom, menu }
}
