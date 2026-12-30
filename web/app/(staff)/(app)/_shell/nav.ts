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
import { placesFor, type Place, type PlaceInput } from '@amara/shared'

export type NavItem = { href: string; label: string; icon: string }

// Lock's address: never one a person can type.
export const LOCK = '#lock'

// ===== 1. Every place, in words ==============================================
const ITEM: Record<Place, NavItem> = {
  home: { href: '/home/', label: 'Home', icon: 'home' },
  'check-ins': { href: '/check-ins/', label: 'Check-Ins', icon: 'key' },
  'in-house': { href: '/in-house/', label: 'In house', icon: 'users' },
  rooms: { href: '/rooms/', label: 'Rooms', icon: 'bed' },
  tvs: { href: '/tvs/', label: 'Pair a TV', icon: 'tv' },
  'gold-list': { href: '/gold-list/', label: 'Gold List', icon: 'crown' },
  inventory: { href: '/inventory/', label: 'Inventory', icon: 'box' },
  requests: { href: '/requests/', label: 'Requests', icon: 'bell' },
  menu: { href: '/menu/', label: 'Menu', icon: 'dish' },
  screens: { href: '/rooms/', label: 'Screens', icon: 'tv' },
  history: { href: '/history/', label: 'History', icon: 'clock' },
  opinions: { href: '/opinions/', label: 'Private Opinions', icon: 'heart' },
  details: { href: '/details/', label: 'Details', icon: 'sliders' },
  team: { href: '/team/', label: 'Team', icon: 'users' },
  removed: { href: '/removed/', label: 'Removed', icon: 'bin' },
  services: { href: '/services/', label: 'Services', icon: 'briefcase' },
  admin: { href: '/admin/', label: 'Admin', icon: 'shield' },
  automations: { href: '/automations/', label: 'Automations', icon: 'bolt' },
  // Not a screen: the shell locks the app when it is pressed.
  lock: { href: LOCK, label: 'Lock', icon: 'lock' },
}

// ===== 2. Which places this person gets (shared/places.ts) ====================
// On Home's big buttons, along the bottom (a rail down the left on a
// desktop), and behind the menu icon. A restaurant's Rooms is called Screens.
export type BigKey = NavItem & { place: Place }
export function navFor(input: PlaceInput): {
  keys: BigKey[]
  bottom: NavItem[]
  menu: NavItem[]
} {
  const { keys, bottom, menu } = placesFor(input)
  return {
    keys: keys.map((place) => ({ place, ...ITEM[place] })),
    // Kitchen and bar: the same words and picture as Home's button.
    bottom: bottom.map((k) =>
      k === 'in-house' && (input.job === 'kitchen' || input.job === 'bar')
        ? { ...ITEM[k], label: 'Take an order', icon: 'plus' }
        : ITEM[k],
    ),
    menu: menu.map((k) => ITEM[k]),
  }
}

// Is this address one of the person's places? Anything else is sent Home.
// Requests is always reachable by address and by the bell, for a hotel.
export function mayOpen(path: string, input: PlaceInput): boolean {
  const here = path.endsWith('/') ? path : `${path}/`
  const { keys, bottom, menu } = navFor(input)
  const hrefs = [...keys, ...bottom, ...menu].map((i) => i.href)
  if (input.kind === 'hotel') hrefs.push('/requests/')
  // A TV's square code opens TVs for whoever scans it. Somebody who may not
  // pair is told who can (tvs/TvsBody.tsx), not sent Home without a word.
  hrefs.push('/tvs/')
  // The addresses that Admin holds still open by themselves, for Home's
  // steps and links people saved.
  if (input.canEdit)
    hrefs.push(
      '/rooms/',
      '/menu/',
      '/details/',
      '/team/',
      '/services/',
      '/removed/',
      '/automations/',
    )
  return hrefs.some((h) => here === h || here.startsWith(h))
}
