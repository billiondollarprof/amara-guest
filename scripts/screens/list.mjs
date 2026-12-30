// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * screens/list.mjs: every staff screen, once, for the checks that walk them
 * all (align.mjs and night.mjs).
 *
 * Each has the words that say it is ready, and what to press first when the
 * thing to look at is a window. A new staff screen is added here.
 *
 * Never: leave a screen out to get a check green.
 */

export const SCREENS = [
  { path: '/home/', ready: 'guests arrived in the last 7 days' },
  { path: '/check-ins/', ready: 'rooms in use' },
  { path: '/check-ins/', ready: 'rooms in use', press: '102', as: 'check in window' },
  { path: '/check-ins/', ready: 'rooms in use', press: '101', as: 'check out window' },
  { path: '/rooms/', ready: 'Add rooms' },
  { path: '/rooms/', ready: 'Add rooms', press: '101', as: 'room window' },
  { path: '/tvs/', ready: 'with a TV (' },
  { path: '/tvs/?code=KMRTXH', ready: 'with a TV (', as: 'tvs scanned' },
  { path: '/tvs/', ready: 'with a TV (', press: 'About: Pairing a TV', as: 'tvs help' },
  { path: '/in-house/', ready: 'Find a guest' },
  { path: '/in-house/', ready: 'Find a guest', press: '103', as: 'guest window' },
  { path: '/gold-list/', ready: '2 guests' },
  { path: '/history/', ready: 'Count the cash in hand' },
  { path: '/opinions/', ready: 'Only your team sees them' },
  {
    path: '/opinions/',
    ready: 'Only your team sees them',
    press: 'Contact guest',
    opens: '[id^="contact-"]',
    as: 'open card',
  },
  { path: '/requests/', ready: 'No requests yet' },
  { path: '/details/', ready: 'What guests are told' },
  { path: '/removed/', ready: 'then it goes for good' },
  { path: '/admin/?tab=rooms', ready: 'Add rooms', as: 'admin rooms' },
  { path: '/admin/?tab=tvs', ready: 'with a TV (', as: 'admin tvs' },
  { path: '/admin/?tab=details', ready: 'What guests are told', as: 'admin details' },
  { path: '/admin/?tab=removed', ready: 'then it goes for good', as: 'admin removed' },
  { path: '/admin/?tab=services', ready: 'What we can build for you', as: 'admin services' },
  { path: '/admin/?tab=automations', ready: 'Coming soon', as: 'admin automations' },
  { path: '/services/', ready: 'What we can build for you' },
  { path: '/automations/', ready: 'Coming soon' },
  // A restaurant's own screens, as The Saffron Table.
  { path: '/home/', ready: 'screens paired', restaurant: true, as: 'restaurant' },
  { path: '/menu/', ready: 'Add a dish', restaurant: true },
  { path: '/menu/', ready: 'Add a dish', restaurant: true, press: 'Jollof', as: 'dish window' },
  { path: '/tvs/', ready: 'with a TV (', restaurant: true, as: 'restaurant tvs' },
  { path: '/rooms/', ready: 'Add screens', restaurant: true, as: 'restaurant' },
  { path: '/details/', ready: 'Thank-you', restaurant: true, as: 'restaurant' },
  { path: '/removed/', ready: 'then it goes for good', restaurant: true, as: 'restaurant' },
  { path: '/opinions/', ready: 'No opinions yet', restaurant: true, as: 'restaurant' },
]
