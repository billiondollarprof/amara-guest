// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/auth/offline-pin.ts: checking the PIN on this device when there is no
 * internet. The pharmacy's way (its lib/auth/offline-pin.ts).
 *
 * Why: Anthony, 2027-01-01: "Yes, do the PIN the way the pharmacy does". The
 * app locks after 15 minutes, and a hotel with no internet was locked out.
 *
 * How it is hard to break:
 *   - The PIN itself is never kept. What is kept is a mark made from it with
 *     600,000 slow steps, so each guess takes time.
 *   - The mark also needs a key the browser made and will not show to any code.
 *   - 5 wrong tries, and only the internet opens it again. A try is counted
 *     before it is checked, so closing the page saves nobody a try.
 * It stops staff and guests. It does not stop a skilled thief with the whole
 * device and time: 4 digits are only 10,000 choices (SECURITY.md section 2).
 *
 * Made only after the database has said the PIN is right; gone when the
 * database refuses a PIN here, and at sign out (lib/offline/store.ts).
 *
 * Never: keep or log the PIN; use this while the database can be asked; use it
 * for an action that needs the PIN (pin-door.ts): those are online only.
 */
import { personHere } from '../offline/person'
import { dropRaw, getRaw, putRaw } from '../offline/store'

const STEPS = 600_000
export const MOST_TRIES = 5

type Kept = { salt: Uint8Array<ArrayBuffer>; key: CryptoKey; mark: ArrayBuffer; tries: number }
const nameOf = (person: string) => `${person} pin`

// ===== 1. The slow steps =====================================================
async function slowly(pin: string, salt: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  const typed = new TextEncoder().encode(pin)
  const key = await crypto.subtle.importKey('raw', typed, 'PBKDF2', false, ['deriveBits'])
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: STEPS },
    key,
    256,
  )
}

// ===== 2. Keep the mark, once the database has said the PIN is right =========
export async function rememberPin(person: string, pin: string): Promise<void> {
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16))
    // false: no code can ever read this key, this app's own included.
    const key = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
      'verify',
    ])
    const mark = await crypto.subtle.sign('HMAC', key, await slowly(pin, salt))
    // Signed out meanwhile: nothing of theirs stays.
    if (personHere()?.id !== person) return
    await putRaw(nameOf(person), { salt, key, mark, tries: 0 } satisfies Kept)
  } catch {
    // Not kept: this device needs the internet to unlock.
  }
}
export const forgetPin = (person: string) => dropRaw(nameOf(person))

// ===== 3. Check it with no internet ==========================================
// 'offline': no mark here, so only the database can say. 'tries': too many
// wrong ones.
export async function checkPinHere(
  person: string,
  pin: string,
): Promise<'ok' | 'wrong' | 'offline' | 'tries'> {
  const name = nameOf(person)
  const kept = await getRaw<Kept>(name)
  if (!kept) return 'offline'
  if (kept.tries >= MOST_TRIES) return 'tries'
  const tries = kept.tries + 1
  await putRaw(name, { ...kept, tries })
  // The count did not stay: without it there would be no limit.
  if ((await getRaw<Kept>(name))?.tries !== tries) return 'offline'
  try {
    const typed = await slowly(pin, kept.salt)
    if (await crypto.subtle.verify('HMAC', kept.key, kept.mark, typed)) {
      await putRaw(name, { ...kept, tries: 0 })
      return 'ok'
    }
  } catch {
    return 'offline'
  }
  return tries >= MOST_TRIES ? 'tries' : 'wrong'
}
