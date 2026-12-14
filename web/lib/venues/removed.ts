// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/venues/removed.ts: how long something removed can be put back, and
 * the words for it.
 *
 * Why: request 34 (Anthony, 2026-12-14): removed things go after 30 days
 * unless put back first. The database refuses Put back after that
 * (too_late_to_put_back, error 55000) and deletes them every night
 * (purge_removed).
 *
 * Never: change KEEP_DAYS here alone. The migration holds the same 30.
 */

export const KEEP_DAYS = 30

export const TOO_LATE = `It was removed over ${KEEP_DAYS} days ago, so it can no longer be put back.`

// Whole days left before it goes: 30 on the day it was removed, then down.
export function daysLeft(archivedAt: string, now = new Date()): number {
  const gone = Date.parse(archivedAt) + KEEP_DAYS * 86_400_000
  return Math.max(0, Math.ceil((gone - now.getTime()) / 86_400_000))
}

export function daysLeftWords(days: number): string {
  if (days <= 1) return 'Goes for good within a day'
  return `Goes for good in ${days} days`
}
