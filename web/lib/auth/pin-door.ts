// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * pin-door.ts: call one of the six actions that take the person's PIN
 * (20261216050000_pin_actions) and turn its one word answer into plain words.
 *
 * Why: the six actions answer the same way (done, wrong_pin, locked,
 * no_pin), so their words live in one place and no two screens disagree.
 *
 * Never: keep or log the PIN.
 */
import type { PostgrestError, SupabaseClient } from '@supabase/supabase-js'

// The answer that means: five wrong PINs, sign in again.
export const PIN_LOCKED = 'locked'

const WORDS: Record<string, string> = {
  wrong_pin: 'That PIN is not right. Please try again.',
  no_pin: 'You have no PIN yet. Sign out, then sign in again to choose one.',
  // Check out while money is owed (20261216070000_guest_bill). The screen
  // asks for payment first, so this only shows if a charge landed meanwhile.
  owes: 'Something is still to pay. Take the payment first.',
}

type Door = { value: string; problem: null } | { value: null; problem: string }

// Runs the action. value is the database's answer (done, or a new key);
// problem is PIN_LOCKED or a plain sentence.
export async function pinDoor(
  db: SupabaseClient,
  fn: string,
  args: Record<string, unknown>,
  pin: string,
  problemOf: (error: PostgrestError) => string,
): Promise<Door> {
  const { data, error } = await db.rpc(fn, { ...args, p_pin: pin })
  if (error) return { value: null, problem: problemOf(error) }
  const word = String(data)
  if (word === PIN_LOCKED) return { value: null, problem: PIN_LOCKED }
  if (WORDS[word]) return { value: null, problem: WORDS[word] }
  return { value: word, problem: null }
}
