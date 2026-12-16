// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/nav.ts: where each staff screen sits. The places used all day are
 * buttons along the bottom of a phone (a rail down the left on a desktop).
 * Everything used less sits behind the menu icon at the top right, with
 * the lock and sign out, as in Rhema.
 *
 * Why: Anthony, 2026-12-14 (request 35): "The most important buttons
 * should sit at the bottom ... the ones that are not usually used ... behind
 * the hamburger, including the sign out button, the lock screen, just like
 * in Rhema."
 *
 * Never: show an admin only place to anyone without admin access. The
 * database refuses them anyway; hiding it keeps the screen honest.
 */
import type { VenueKind } from '@/lib/venues/data'

export type NavItem = { href: string; label: string; icon: string }

// ===== 1. Along the bottom ===================================================
export function navItems(kind: VenueKind, seesGuests = true): NavItem[] {
  // A restaurant: its menu and its screens. No check ins, no Gold List.
  if (kind === 'restaurant')
    return [
      { href: '/home/', label: 'Home', icon: 'home' },
      { href: '/menu/', label: 'Menu', icon: 'dish' },
      { href: '/rooms/', label: 'Screens', icon: 'tv' },
    ]
  // Kitchen, bar, storekeeper and housekeeping never see guests.
  if (!seesGuests)
    return [
      { href: '/home/', label: 'Home', icon: 'home' },
      { href: '/rooms/', label: 'Rooms', icon: 'bed' },
    ]
  return [
    { href: '/home/', label: 'Home', icon: 'home' },
    { href: '/check-ins/', label: 'Check-Ins', icon: 'key' },
    { href: '/in-house/', label: 'In house', icon: 'users' },
    { href: '/rooms/', label: 'Rooms', icon: 'bed' },
    { href: '/gold-list/', label: 'Gold List', icon: 'crown' },
  ]
}

// ===== 2. Behind the menu icon ===============================================
// seesAll: owner, manager and supervisor see the Team (BUILD A.3).
// seesGuests: Private Opinions, for every job that deals with guests (4.1b).
// hotel: Requests from the Concierge on the TVs, for every job (4.2).
// desk: those who take payments see History, their takings (OPEN 52, 2b).
export function moreItems(
  admin: boolean,
  seesAll = admin,
  seesGuests = seesAll,
  hotel = false,
  desk = admin,
): NavItem[] {
  return [
    ...(hotel ? [{ href: '/requests/', label: 'Requests', icon: 'bell' }] : []),
    // The hotel's menus, by department (BOOKINGS-AND-BILLS.md 9).
    ...(hotel ? [{ href: '/menu/', label: 'Menu', icon: 'dish' }] : []),
    ...(hotel && desk ? [{ href: '/history/', label: 'History', icon: 'clock' }] : []),
    ...(seesGuests ? [{ href: '/opinions/', label: 'Private Opinions', icon: 'heart' }] : []),
    { href: '/details/', label: 'Details', icon: 'sliders' },
    ...(seesAll ? [{ href: '/team/', label: 'Team', icon: 'users' }] : []),
    ...(admin ? [{ href: '/removed/', label: 'Removed', icon: 'bin' }] : []),
    { href: '/services/', label: 'Services', icon: 'briefcase' },
    { href: '/automations/', label: 'Automations', icon: 'bolt' },
  ]
}
