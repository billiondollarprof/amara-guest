// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * stays.ts: the words staff see about a stay, the same on every screen.
 *
 * Why: "First visit", "Second visit", "Visit 4" and the Gold List line are
 * read many times a day at the front desk; one place keeps them the same.
 *
 * Never: show a guest's details in a message that may be read aloud or
 * logged. These lines carry a name and a room only.
 */
import { GOLD_LIST_FROM_VISIT } from './greeting'

const ORDINAL = ['First', 'Second']

export function visitWords(visit: number): string {
  if (!Number.isFinite(visit) || visit < 1) return 'First visit'
  return visit <= ORDINAL.length ? `${ORDINAL[visit - 1]} visit` : `Visit ${visit}`
}

export function isGold(visit: number): boolean {
  return Number.isFinite(visit) && visit >= GOLD_LIST_FROM_VISIT
}

// The line shown after a check in. The third visit is the one that joins
// the Gold List; later visits are already on it.
export function checkedInLine(name: string, room: string, visit: number): string {
  const base = `${name} is in ${room}. ${visitWords(visit)}`
  if (visit === GOLD_LIST_FROM_VISIT) return `${base}, and now on the Gold List.`
  if (isGold(visit)) return `${base}, on the Gold List.`
  return `${base}.`
}
