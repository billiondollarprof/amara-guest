// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * greeting.ts: what the TV says to a guest, from how many times they have
 * stayed at this venue.
 *
 * Why: the web TV page and the Worker must agree on the words and on when a
 * guest joins the Gold List, so the rule lives here once.
 *
 * Never: invent a title for the guest (Mr, Mrs) the front desk did not
 * give, or say "welcome back" to a first visit.
 */

// 1. The three kinds of welcome (Anthony, 2026-12-13).
export type WelcomeKind = 'first' | 'return' | 'loyal'

// 2. A guest joins the Gold List on their third stay.
export const GOLD_LIST_FROM_VISIT = 3

// 3. Which welcome a visit number gets. A visit number below 1 is treated as
//    a first visit, so bad data never shows "welcome back" to a stranger.
export function welcomeKind(visitNumber: number): WelcomeKind {
  if (!Number.isFinite(visitNumber) || visitNumber < 2) return 'first'
  if (visitNumber < GOLD_LIST_FROM_VISIT) return 'return'
  return 'loyal'
}

// 4. The words on the screen. The name is shown exactly as the front desk
//    typed it, trimmed. An empty name falls back to a greeting with no name.
export function welcomeLines(
  kind: WelcomeKind,
  guestName: string,
  venueName: string,
): { title: string; line: string } {
  const name = guestName.trim()
  const venue = venueName.trim()
  if (kind === 'return') {
    return {
      title: name ? `Welcome back, ${name}` : 'Welcome back',
      line: `It is lovely to see you again at ${venue}.`,
    }
  }
  if (kind === 'loyal') {
    return {
      title: name ? `Welcome home, ${name}` : 'Welcome home',
      line: `Thank you for your loyalty. ${venue} is always glad to have you.`,
    }
  }
  return {
    title: name ? `Welcome, ${name}` : 'Welcome',
    line: `We are delighted to have you at ${venue}.`,
  }
}
