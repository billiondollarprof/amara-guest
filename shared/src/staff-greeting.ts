// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * staff-greeting.ts: the words at the top of Home for the person who signed
 * in: "Good morning, Amarachi", "Welcome back, Amarachi", "Night owl,
 * Amarachi".
 *
 * Why: Anthony, 2026-12-18 (docs/product/HOME-SCREEN.md): the greeting calls
 * the person by name, changes with the hour, varies each time they sign in,
 * says "Nice to meet you" the first time, has a friendly night line, and is
 * never the same words twice running.
 *
 * Never: call somebody by a name the venue did not give (no name: the line
 * without one); repeat the last greeting word for word.
 */

// 1. The part of the day, from the hour at the venue (0 to 23).
export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night'

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 17) return 'afternoon'
  if (hour >= 17 && hour < 22) return 'evening'
  return 'night'
}

// 2. The lines for each part of the day. "{name}" is the person's first
//    name; a line with no name drops ", {name}" or " {name}" cleanly.
const LINES: Record<DayPart, string[]> = {
  morning: ['Good morning, {name}', 'Welcome back, {name}', 'Nice to see you today, {name}'],
  afternoon: ['Good afternoon, {name}', 'Welcome back, {name}', 'Nice to see you today, {name}'],
  evening: ['Good evening, {name}', 'Welcome back, {name}', 'Nice to see you this evening, {name}'],
  night: ['Night owl, {name}', 'Working late, {name}', 'Good evening, {name}'],
}
const FIRST = 'Nice to meet you, {name}'

// 3. The first name to greet: the first word of the full name, if any.
export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? '').trim().split(/\s+/)[0] ?? ''
}

function fill(line: string, name: string): string {
  return name ? line.replace('{name}', name) : line.replace(/,? \{name\}/, '')
}

// 4. The greeting. first: this person has never been greeted on this
//    device. last: the words shown last time, so they are not shown again.
//    pick: a number from 0 to 1 that chooses among the lines left (a fresh
//    Math.random() on the screen; fixed in the tests).
export function staffGreeting({
  hour,
  name,
  first,
  last,
  pick,
}: {
  hour: number
  name: string
  first: boolean
  last: string | null
  pick: number
}): string {
  if (first) return fill(FIRST, name)
  const lines = LINES[dayPart(hour)].map((line) => fill(line, name))
  const fresh = lines.filter((line) => line !== last)
  const choice = Math.min(fresh.length - 1, Math.max(0, Math.floor(pick * fresh.length)))
  return fresh[choice] ?? lines[0]!
}
