// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/home/greeting.ts: which greeting this person sees now, and what this
 * device remembers for it: when they last used the app here, the words they
 * last saw, and the day they were last told Good morning. The words are in
 * shared/staff-greeting.ts.
 *
 * Why: Anthony, 2026-12-24: the greeting changes when somebody comes back,
 * by how long they were away, whether they signed in or only unlocked. Kept
 * for each person, because a front desk computer is shared.
 *
 * Whether an account is new comes from the account (session.tsx), never from
 * what this device remembers: a new phone is not a new person.
 *
 * Never: keep anything about guests; fail when storage is blocked (the
 * greeting is then simply chosen afresh each time).
 */
import {
  AWAY_MS,
  dayPart,
  staffGreeting,
  workingDay,
  type DayPart,
  type StaffGreeting,
} from '@amara/shared'

type Kept = {
  // The last time this person used the app on this device.
  seen: number
  // They came back after this long and have not been greeted for it yet.
  away: number | null
  shown: (StaffGreeting & { name: string; part: DayPart }) | null
  goodDay: string | null
}

const key = (userId: string) => `amara-guest-greeting:${userId}`

function read(userId: string): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key(userId)) ?? 'null') as Kept | null
    return kept && typeof kept.seen === 'number' ? kept : null
  } catch {
    return null
  }
}
function write(userId: string, kept: Kept) {
  try {
    localStorage.setItem(key(userId), JSON.stringify(kept))
  } catch {
    // Storage blocked: nothing is remembered.
  }
}

// ===== 1. This person is using the app now ===================================
// Called on every screen, so an hour spent on Check-Ins is not "away".
export function markHere(userId: string, now = Date.now()) {
  const kept = read(userId)
  if (!kept) return
  const gap = now - kept.seen
  if (gap >= AWAY_MS) kept.away = gap
  else if (gap >= 0 && gap < 20_000) return
  write(userId, { ...kept, seen: now })
}

// Signing out: the next sign in is greeted afresh, however soon.
export function markLeft(userId: string) {
  const kept = read(userId)
  if (kept) write(userId, { ...kept, away: kept.away ?? 0 })
}

// ===== 2. The greeting to show ===============================================
function hourAt(timeZone: string, now: number): number {
  return (
    Number(
      new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone }).format(now),
    ) % 24
  )
}

export function greetingFor({
  userId,
  name,
  timeZone,
  newAccount,
}: {
  userId: string
  name: string
  timeZone: string
  newAccount: boolean
}): StaffGreeting {
  const now = Date.now()
  markHere(userId, now)
  const kept = read(userId)
  const hour = hourAt(timeZone, now)
  const part = dayPart(hour)
  const shown = kept?.shown ?? null
  // Still here, the same part of the day: the same words stay.
  if (kept && shown && kept.away === null && shown.part === part && shown.name === name)
    return { title: shown.title, line: shown.line }
  const day = workingDay(now, timeZone)
  const words = staffGreeting({
    hour,
    name,
    first: newAccount && !shown,
    awayMs: kept?.away ?? null,
    goodDone: kept?.goodDay === day,
    last: shown,
    pick: Math.random(),
  })
  write(userId, {
    seen: now,
    away: null,
    shown: { ...words, name, part },
    // Any greeting by day is that day's first: no Good morning after it.
    goodDay: part === 'night' ? (kept?.goodDay ?? null) : day,
  })
  return words
}
