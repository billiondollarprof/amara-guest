// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/drafts/drafts.ts: what somebody typed and has not saved yet, kept on this
 * device for 24 hours, so a refresh or a closed app does not lose it.
 *
 * Why: Anthony, 2026-12-31: a count is saved as a draft, and the person
 * continues from where they stopped or deletes it and starts afresh. As
 * Rhema's lib/drafts/drafts.ts, with its longer time, 24 hours. Rhema scrambles
 * its drafts and wipes them at sign out, because they are medical records.
 *
 * How: written at each key, not a moment after, so even a phone that dies in
 * the middle keeps the last number.
 *
 * Never: show one person's draft to another; keep a guest's name, phone, room
 * or bill here, because it is plain text on the device; say a draft is saved
 * when the device refused to keep it.
 */
const KEEP_MS = 24 * 60 * 60 * 1000
const key = (userId: string, name: string) => `amara-guest-draft:${userId}:${name}`

export type Draft<T> = { savedAt: number; value: T }

// Whether the device kept it.
export function saveDraft(userId: string, name: string, value: unknown): boolean {
  try {
    localStorage.setItem(key(userId, name), JSON.stringify({ savedAt: Date.now(), value }))
    return true
  } catch {
    return false
  }
}

// Null when there is none, it is too old, or it is not what was kept.
export function readDraft<T>(
  userId: string,
  name: string,
  isRight: (value: unknown) => value is T,
): Draft<T> | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key(userId, name)) ?? 'null') as Draft<unknown>
    if (!kept) return null
    if (Date.now() - kept.savedAt < KEEP_MS && isRight(kept.value))
      return { savedAt: kept.savedAt, value: kept.value }
    clearDraft(userId, name)
  } catch {
    // Storage blocked, or not readable: there is no draft.
  }
  return null
}

export function clearDraft(userId: string, name: string): void {
  try {
    localStorage.removeItem(key(userId, name))
  } catch {
    // Storage blocked: nothing was kept.
  }
}
