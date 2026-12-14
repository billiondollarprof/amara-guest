// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/nav.ts: the staff screens, in the order staff use them, with
 * their icons. The side rail (desktop) and the bottom bar (phone) both draw
 * this one list, so they can never disagree. A restaurant has its own
 * list: Menu and Screens in place of Check-Ins, Rooms and the Gold List.
 */
import type { VenueKind } from '@/lib/venues/data'

export type NavItem = { href: string; label: string; icon: string }

export function navItems(kind: VenueKind): NavItem[] {
  // A restaurant: its menu and its screens. No check ins, no Gold List.
  if (kind === 'restaurant')
    return [
      { href: '/home/', label: 'Home', icon: 'home' },
      { href: '/menu/', label: 'Menu', icon: 'dish' },
      { href: '/rooms/', label: 'Screens', icon: 'tv' },
      { href: '/details/', label: 'Details', icon: 'sliders' },
    ]
  return [
    { href: '/home/', label: 'Home', icon: 'home' },
    { href: '/check-ins/', label: 'Check-Ins', icon: 'key' },
    { href: '/rooms/', label: 'Rooms', icon: 'bed' },
    { href: '/gold-list/', label: 'Gold List', icon: 'crown' },
    { href: '/details/', label: 'Details', icon: 'sliders' },
  ]
}
