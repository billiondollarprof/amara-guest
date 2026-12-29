// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * opinions.ts: the words and faces of Private Opinions (PLAN.md item 6),
 * shared by the guest's phone page and, later, the staff screen.
 *
 * Why: the mood a guest taps (1 to 5) must read the same everywhere.
 *
 * Never: a promise that someone is coming. This is not for emergencies,
 * so a sad face gets one short apology and a pointer to the desk.
 */

export type Mood = 1 | 2 | 3 | 4 | 5
export type VenueKind = 'hotel' | 'restaurant'

// ===== 1. The five faces, saddest first =====================================
export const MOODS: { mood: Mood; face: string; word: string }[] = [
  { mood: 1, face: '😞', word: 'Disappointed' },
  { mood: 2, face: '🙁', word: 'Not good' },
  { mood: 3, face: '😐', word: 'Just okay' },
  { mood: 4, face: '🙂', word: 'Very good' },
  { mood: 5, face: '😍', word: 'Excellent' },
]

export const NOTE_MAX = 1000

// ===== 2. What the venue says, in turn =====================================
export function opinionQuestion(kind: VenueKind, venue: string): string {
  return kind === 'hotel'
    ? 'How are you doing so far? We would love to hear from you.'
    : `How is everything at ${venue} today?`
}

// The reply that fits the face, then the box for a note.
export function opinionReply(mood: Mood): string {
  if (mood <= 2) return 'We are sorry to hear that. Would you tell us what went wrong?'
  if (mood === 3) return 'Thank you. What would have made it better?'
  return 'Wonderful, thank you. Is there anything you would like us to know?'
}

// Under a sad face only: where to go for something urgent.
export function opinionUrgent(kind: VenueKind): string {
  return kind === 'hotel'
    ? 'For anything urgent, please call the front desk.'
    : 'For anything urgent, please speak to a member of staff.'
}

export function opinionThanks(venue: string): string {
  return `Thank you. Your opinion goes privately to ${venue}.`
}

// ===== 6. The staff list (BUILD 4.1b) ========================================
// An unhappy opinion (1 or 2) nobody has handled needs attention. As in
// Amara's inbox, those come first, newest first, then everything else,
// newest first: a split, so "newest first" holds inside each part.
export type StaffOpinion = { mood: Mood; created_at: string; attended_at: string | null }

export function needsAttention(o: StaffOpinion): boolean {
  return o.mood <= 2 && o.attended_at === null
}

export function opinionOrder<T extends StaffOpinion>(list: T[]): T[] {
  const newest = [...list].sort((a, b) => b.created_at.localeCompare(a.created_at))
  return [...newest.filter(needsAttention), ...newest.filter((o) => !needsAttention(o))]
}

// How many of each face, and how many need attention.
export function opinionCounts(list: StaffOpinion[]): { byMood: number[]; attention: number } {
  const byMood = [0, 0, 0, 0, 0]
  for (const o of list) byMood[o.mood - 1] = (byMood[o.mood - 1] ?? 0) + 1
  return { byMood, attention: list.filter(needsAttention).length }
}
