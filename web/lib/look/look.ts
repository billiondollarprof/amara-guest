// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/look/look.ts: the light or night look, chosen on this device.
 *
 * Why: Anthony, 2026-12-27, asked for the night mode Rhema has. Built the way
 * Rhema's web/lib/theme/theme.ts is: the choice is kept on the device, so the
 * front desk's tablet keeps the look the night shift chose.
 *
 * LOOK_FIRST runs in app/layout.tsx before the page draws, so a dark screen
 * never flashes white first. The colours are in app/looks.css, and only the
 * staff screens take them.
 *
 * Never: keep anything about a person here. It is one word: light or dark.
 */

// ===== 1. Where it is kept, and the two looks =====
export const LOOK_KEY = 'amara-guest-look'
export type Look = 'light' | 'dark'

// ===== 2. Read and set =====
export function currentLook(): Look {
  if (typeof document === 'undefined') return 'light'
  return document.documentElement.dataset.look === 'dark' ? 'dark' : 'light'
}

export function setLook(look: Look) {
  document.documentElement.dataset.look = look
  try {
    localStorage.setItem(LOOK_KEY, look)
  } catch {
    // A private or full device: the look still changes for now.
  }
}

// ===== 3. The first thing the page runs, before it draws =====
export const LOOK_FIRST = `(function () {
  try {
    if (localStorage.getItem('${LOOK_KEY}') === 'dark') document.documentElement.dataset.look = 'dark';
  } catch (e) {}
})();`
