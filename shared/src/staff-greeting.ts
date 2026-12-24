// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * staff-greeting.ts: the words at the top of Home for the person who signed
 * in: a title ("Hello, Amarachi") and a short line under it ("How are you
 * doing today?").
 *
 * Why: Anthony, 2026-12-18, 12-21 and 12-24: by name, and always changing.
 * - "Nice to meet you" once ever, the day the account is made.
 * - The first time each day: Good morning, afternoon or evening.
 * - Back after half an hour or more: a different greeting, which also knows
 *   a short break from hours away, and from days away.
 * - At night, the night lines.
 *
 * Never: call somebody by a name the venue did not give (no name: the line
 * without one); say the last greeting again; state a thing the app does not
 * know ("everything is as you left it").
 */

export type StaffGreeting = { title: string; line: string }

const MINUTE = 60_000
// Away this long, and the next look at Home greets afresh. The screen locks
// after 15 minutes, so a short lock keeps the words that were there.
export const AWAY_MS = 30 * MINUTE
const HOURS_AWAY_MS = 3 * 60 * MINUTE
const DAYS_AWAY_MS = 3 * 24 * 60 * MINUTE

// ===== 1. The part of the day, from the hour at the venue (0 to 23) ==========
export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night'

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 22) return 'evening'
  return 'night'
}

// The working day at the venue, as a date. It turns at 5 in the morning, so
// a night shift is one day and midnight is not a new "Good evening".
export function workingDay(now: number, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).format(new Date(now - 5 * 60 * MINUTE))
}

// ===== 2. The words ==========================================================
// "{name}" is the person's first name; with no name it drops out cleanly.
type Pair = [title: string, line: string]
const FIRST: Pair = ['Nice to meet you, {name}', 'Good to have you with us.']

const GOOD: Record<Exclude<DayPart, 'night'>, Pair[]> = {
  morning: [
    ['Good morning, {name}', 'How are you doing today?'],
    ['Good morning, {name}', 'Hope you slept well.'],
    ['Good morning, {name}', 'Have a lovely day ahead.'],
  ],
  afternoon: [
    ['Good afternoon, {name}', 'How are you doing today?'],
    ['Good afternoon, {name}', 'How is your day going?'],
    ['Good afternoon, {name}', 'Hope the day has been kind to you.'],
  ],
  evening: [
    ['Good evening, {name}', 'How has your day been?'],
    ['Good evening, {name}', 'How are you doing?'],
    ['Good evening, {name}', 'Hope it is a calm one.'],
  ],
}
// Back after a short break.
const SOON: Pair[] = [
  ['Welcome back, {name}', 'Good to see you again.'],
  ['Hello again, {name}', 'How is it going?'],
  ['There you are, {name}', 'Good to have you back.'],
  ['Good to have you back, {name}', 'Ready when you are.'],
]
// Back after hours.
const LATER: Pair[] = [
  ['Hello, {name}', 'How are you doing today?'],
  ['Nice to see you again, {name}', 'How has your day been?'],
  ['Welcome back, {name}', 'Hope the day is going well.'],
  ['Good to see you, {name}', 'How is everything?'],
]
// Back after days.
const DAYS: Pair[] = [
  ['Good to see you again, {name}', 'It has been a few days. How have you been?'],
  ['Welcome back, {name}', 'It has been a few days. Hope you are well.'],
]
const NIGHT: Pair[] = [
  ['Night owl, {name}', 'How is the night going?'],
  ['Working late, {name}', 'Thank you for keeping watch.'],
  ['Hello, {name}', 'Hope the night is a calm one.'],
  ['Welcome back, {name}', 'Hope the night is going well.'],
]

// ===== 3. The first name to greet: the first word of the full name, if any ===
export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? ''
}

function fill([title, line]: Pair, name: string): StaffGreeting {
  return { title: name ? title.replace('{name}', name) : title.replace(/,? \{name\}/, ''), line }
}

// ===== 4. The greeting =======================================================
// first: the account was made today and nobody has greeted it yet.
// awayMs: how long since this person last used the app here; null: not known.
// goodDone: "Good morning" (or afternoon, evening) was said this working day.
// last: what was shown last time. pick: 0 to 1, chooses among the lines left
// (a fresh Math.random() on the screen; fixed in the tests).
export function staffGreeting({
  hour,
  name,
  first,
  awayMs = null,
  goodDone = false,
  last,
  pick,
}: {
  hour: number
  name: string
  first: boolean
  awayMs?: number | null
  goodDone?: boolean
  last: StaffGreeting | null
  pick: number
}): StaffGreeting {
  if (first) return fill(FIRST, name)
  const part = dayPart(hour)
  const away = awayMs ?? 0
  const pairs =
    away >= DAYS_AWAY_MS
      ? DAYS
      : part === 'night'
        ? NIGHT
        : !goodDone
          ? GOOD[part]
          : away >= HOURS_AWAY_MS
            ? LATER
            : SOON
  // Neither the title nor the line of last time, where there is a choice.
  const all = pairs.map((pair) => fill(pair, name))
  const newTitle = all.filter((g) => g.title !== last?.title)
  const fresh = (newTitle.length ? newTitle : all).filter((g) => g.line !== last?.line)
  const from = fresh.length ? fresh : all
  return from[Math.min(from.length - 1, Math.max(0, Math.floor(pick * from.length)))]!
}
