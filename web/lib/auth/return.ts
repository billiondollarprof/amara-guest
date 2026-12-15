// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * auth/return.ts: remember the screen a person was on when the app sent
 * them to sign in or unlock, and take them back to it afterwards.
 *
 * Why: found walking the testing site, 2026-12-15. After the PIN, the app
 * always went to Home, so a front desk on Check-Ins lost its place.
 *
 * Never: send anyone off this site. Only an address on this site that
 * starts with one "/" is kept, and never the sign in page itself.
 */
import { safeReturn } from '@amara/shared'

const KEY = 'amara-return-to'

export function rememberReturn(path: string): void {
  try {
    const safe = safeReturn(path)
    if (safe) sessionStorage.setItem(KEY, safe)
  } catch {
    // Private browsing can refuse storage; Home is fine then.
  }
}

export function takeReturn(): string {
  try {
    const path = safeReturn(sessionStorage.getItem(KEY))
    sessionStorage.removeItem(KEY)
    return path ?? '/home/'
  } catch {
    return '/home/'
  }
}
