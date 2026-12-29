// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/auth/config.ts: the settings sign in needs, in one place.
 *
 * Why: the app is built as plain files, so the Supabase address and its
 * publishable key are baked in at build time by the deploy workflow, for
 * testing or live. The publishable key is public by design: RLS in the
 * database protects the data, not this key.
 *
 * Never: put the secret (service role) key here. Everything in this file
 * reaches every visitor's browser.
 */

// ===== 1. Which Supabase project this build talks to =========================
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ''

// A build without them (a local build) still runs, and says sign in is not
// set up, instead of crashing.
export const isConfigured = SUPABASE_URL !== '' && SUPABASE_KEY !== ''

// ===== 2. Time limits (Rhema's, decided by Anthony 2026-10-28 and 11-08) =====
// No use for 15 minutes: the screen locks and asks for the PIN.
export const LOCK_AFTER_MS = 15 * 60 * 1000
// No use for 24 hours: signed out of this device; an email code again.
export const EXPIRE_AFTER_MS = 24 * 60 * 60 * 1000

// ===== 3. Lengths =============================================================
export const PIN_LENGTH = 4
// Must match mailer_otp_length in scripts/supabase-auth.mjs.
export const CODE_LENGTH = 6
// The deploy sets this once our own sender is in place: the email then shows
// the code alone. Without it the email holds a link, and the page says so.
export const EMAIL_HAS_CODE = process.env.NEXT_PUBLIC_EMAIL_CODE === 'yes'
