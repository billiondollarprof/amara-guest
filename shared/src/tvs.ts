// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/tvs.ts: the TVs of a room: what a scanned square code says, and how
 * the TVs of one room are told apart.
 *
 * Why: Anthony, 2026-12-30: a scan button in the app, and more than one TV in
 * a room, each with its name (docs/product/PAIRING-SALES-SETUP.md).
 *
 * Never: take letters from a square code that is not ours. Anybody can print
 * one, so only this app's own TV address counts.
 */

import { sameSite } from './addresses'

// Up to 6 TVs in a room (20261230100000_many_tvs.sql).
export const TVS_IN_A_ROOM = 6

// The names offered first. What a hotel types itself is offered after them.
export const TV_NAMES = ['Bedroom', 'Sitting room', 'Dining room', 'Second bedroom']

// The 6 letters in a TV's square code, or null for any other code.
// origin: this app's own address. A TV on any of our live addresses counts.
export function lettersFromScan(scanned: string, origin: string): string | null {
  let address: URL
  try {
    address = new URL(scanned.trim())
  } catch {
    return null
  }
  if (!sameSite(address.origin, origin) || !/^\/tvs\/?$/.test(address.pathname)) return null
  const code = address.searchParams.get('code') ?? ''
  return /^[A-Z]{6}$/.test(code) ? code : null
}

// What each TV of one room is called, in the order they were paired: its name,
// or TV 1, TV 2 where it has none. A TV alone in its room needs no name.
export function tvLabels(names: (string | null | undefined)[]): string[] {
  return names.map((name, i) => name || (names.length > 1 ? `TV ${i + 1}` : 'TV'))
}
