// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/nav.ts: the staff screens, in the order staff use them, with
 * their icons. The side rail (desktop) and the bottom bar (phone) both draw
 * this one list, so they can never disagree.
 */
import { placeWord } from '@amara/shared'
import type { VenueKind } from '@/lib/venues/data'

export type NavItem = { href: string; label: string; icon: string }

export function navItems(kind: VenueKind): NavItem[] {
  const word = placeWord(kind)
  return [
    { href: '/home/', label: 'Home', icon: 'home' },
    { href: '/check-ins/', label: 'Check-Ins', icon: 'key' },
    {
      href: '/rooms/',
      label: word.charAt(0).toUpperCase() + word.slice(1),
      icon: kind === 'restaurant' ? 'table' : 'bed',
    },
    { href: '/gold-list/', label: 'Gold List', icon: 'crown' },
    { href: '/details/', label: 'Details', icon: 'sliders' },
  ]
}
