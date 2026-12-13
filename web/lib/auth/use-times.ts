// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/auth/use-times.ts: when this device was last used, and whether the
 * PIN has been typed in this tab.
 *
 * Why: lock after 15 minutes without use, sign out after 24 hours. The last
 * use is kept on the device (localStorage), so closing the browser does not
 * reset it. "Unlocked" is kept for this tab only (sessionStorage), so a new
 * tab or a reopened browser asks for the PIN.
 *
 * Never: keep anything about a guest here.
 */
const LAST_USE = 'amara-guest-last-use'
const UNLOCKED = 'amara-guest-unlocked'
const EMAIL = 'amara-guest-email'

function read(store: Storage | undefined, key: string): string | null {
  try {
    return store?.getItem(key) ?? null
  } catch {
    return null
  }
}

function write(store: Storage | undefined, key: string, value: string | null) {
  try {
    if (value === null) store?.removeItem(key)
    else store?.setItem(key, value)
  } catch {
    // Storage blocked (private browsing): the PIN is simply asked more often.
  }
}

const local = () => (typeof window === 'undefined' ? undefined : window.localStorage)
const tab = () => (typeof window === 'undefined' ? undefined : window.sessionStorage)

export function lastUse(): number {
  return Number(read(local(), LAST_USE) ?? 0)
}
export function markUse(now = Date.now()) {
  write(local(), LAST_USE, String(now))
}
export function isUnlocked(): boolean {
  return read(tab(), UNLOCKED) === '1'
}
export function setUnlocked(value: boolean) {
  write(tab(), UNLOCKED, value ? '1' : null)
}
// The email last used here, so the next sign in is one tap.
export function rememberedEmail(): string {
  return read(local(), EMAIL) ?? ''
}
export function rememberEmail(email: string) {
  write(local(), EMAIL, email)
}
export function forgetDevice() {
  write(local(), LAST_USE, null)
  write(tab(), UNLOCKED, null)
}

// A line for the sign in page (why somebody was signed out), kept for this
// tab so it survives the move from one page to the next.
const NOTICE = 'amara-guest-notice'
export function savedNotice(): string | null {
  return read(tab(), NOTICE)
}
export function saveNotice(line: string | null) {
  write(tab(), NOTICE, line)
}
