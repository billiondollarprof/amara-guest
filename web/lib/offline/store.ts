// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/offline/store.ts: what the app keeps on this device to read with no
 * network, scrambled (AES-GCM) with a key made here that cannot be read out of
 * the browser.
 *
 * Why: the lists hold guests' names and phones. As Rhema's
 * lib/offline/recordCopy.ts, for the same reason (SECURITY.md line 21).
 *
 * Never: keep anything unscrambled; keep the key or a copy after sign out;
 * throw. A device that cannot keep it simply needs the network.
 */
type Sealed = { iv: Uint8Array<ArrayBuffer>; sealed: ArrayBuffer }

// ===== 1. The browser's own store ============================================
let opening: Promise<IDBDatabase | null> | null = null
function open(): Promise<IDBDatabase | null> {
  opening ??= new Promise((done) => {
    try {
      const ask = indexedDB.open('amara-guest-copies', 1)
      ask.onupgradeneeded = () => ask.result.createObjectStore('kept')
      ask.onsuccess = () => done(ask.result)
      ask.onerror = () => done(null)
    } catch {
      done(null)
    }
  })
  return opening
}

async function run<T>(
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest | void,
): Promise<T | null> {
  const db = await open()
  if (!db) return null
  return new Promise((done) => {
    try {
      const deal = db.transaction('kept', mode)
      const ask = work(deal.objectStore('kept'))
      deal.oncomplete = () => done(((ask as IDBRequest | undefined)?.result as T) ?? null)
      deal.onerror = deal.onabort = () => done(null)
    } catch {
      done(null)
    }
  })
}

// ===== 2. The key, one for each person on this device ========================
const keys = new Map<string, Promise<CryptoKey | null>>()
function keyOf(person: string): Promise<CryptoKey | null> {
  let key = keys.get(person)
  if (!key) {
    key = (async () => {
      const kept = await run<CryptoKey>('readonly', (s) => s.get(`${person} key`))
      if (kept) return kept
      const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
        'encrypt',
        'decrypt',
      ])
      await run('readwrite', (s) => s.put(made, `${person} key`))
      return made
    })().catch(() => null)
    keys.set(person, key)
  }
  return key
}

// ===== 3. Keep, read, wipe ===================================================
export async function putAway(person: string, name: string, value: unknown): Promise<void> {
  try {
    const key = await keyOf(person)
    if (!key) return
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const plain = new TextEncoder().encode(JSON.stringify(value))
    const sealed = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)
    // Signed out while it was being scrambled: it is not kept.
    if (keys.has(person)) await run('readwrite', (s) => s.put({ iv, sealed }, `${person} ${name}`))
  } catch {
    // Not kept: this list needs the network.
  }
}

export async function takeOut<T>(person: string, name: string): Promise<T | null> {
  try {
    const kept = await run<Sealed>('readonly', (s) => s.get(`${person} ${name}`))
    const key = kept && (await keyOf(person))
    if (!kept || !key) return null
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: kept.iv }, key, kept.sealed)
    return JSON.parse(new TextDecoder().decode(plain)) as T
  } catch {
    return null
  }
}

// For the PIN's mark (lib/auth/offline-pin.ts), which is no list and brings a
// key of its own. Wiped with everything else.
export const getRaw = <T>(name: string) => run<T>('readonly', (s) => s.get(name))
export const putRaw = (name: string, value: unknown) => run('readwrite', (s) => s.put(value, name))
export const dropRaw = (name: string) => run('readwrite', (s) => s.delete(name))

// Everything, of everybody who used this device.
export async function wipeAll(): Promise<void> {
  keys.clear()
  await run('readwrite', (s) => s.clear())
}
