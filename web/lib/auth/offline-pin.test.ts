// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * offline-pin.test.ts: the PIN check with no internet.
 *
 * Why: a limit of 5 that can be got round is no limit, and a PIN found in the
 * browser's storage is a PIN given away.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const box = new Map<string, unknown>()
let stuck = false
let here: string | null = 'ada'
vi.mock('../offline/store', () => ({
  getRaw: async (name: string) => box.get(name) ?? null,
  putRaw: async (name: string, value: unknown) => void (stuck || box.set(name, value)),
  dropRaw: async (name: string) => void box.delete(name),
}))
vi.mock('../offline/person', () => ({ personHere: () => here && { id: here, email: '' } }))
const { checkPinHere, forgetPin, rememberPin } = await import('./offline-pin')

beforeEach(() => {
  box.clear()
  stuck = false
  here = 'ada'
})

describe('the PIN with no internet', () => {
  it('opens with the right PIN, for its own person only', async () => {
    await rememberPin('ada', '2580')
    expect(await checkPinHere('ada', '0000')).toBe('wrong')
    expect(await checkPinHere('ada', '2580')).toBe('ok')
    expect(await checkPinHere('bola', '2580')).toBe('offline')
  })
  it('stops after 5 wrong tries, even for the right PIN', async () => {
    await rememberPin('ada', '2580')
    const said = []
    for (let i = 0; i < 5; i++) said.push(await checkPinHere('ada', '1111'))
    expect(said).toEqual(['wrong', 'wrong', 'wrong', 'wrong', 'tries'])
    expect(await checkPinHere('ada', '2580')).toBe('tries')
    await rememberPin('ada', '2580')
    expect(await checkPinHere('ada', '2580')).toBe('ok')
  })
  it('a right PIN starts the count again', async () => {
    await rememberPin('ada', '2580')
    for (let i = 0; i < 4; i++) await checkPinHere('ada', '1111')
    expect(await checkPinHere('ada', '2580')).toBe('ok')
    expect(await checkPinHere('ada', '1111')).toBe('wrong')
  })
  it('gives no free tries when the count cannot be kept', async () => {
    await rememberPin('ada', '2580')
    stuck = true
    expect(await checkPinHere('ada', '2580')).toBe('offline')
  })
  it('keeps no PIN, a key nobody can read, and nothing once forgotten or signed out', async () => {
    await rememberPin('ada', '2580')
    const kept = box.get('ada pin') as { key: CryptoKey; mark: ArrayBuffer }
    expect(Object.keys(kept).sort()).toEqual(['key', 'mark', 'salt', 'tries'])
    expect(kept.key.extractable).toBe(false)
    expect(kept.mark.byteLength).toBe(32)
    await forgetPin('ada')
    expect(await checkPinHere('ada', '2580')).toBe('offline')
    here = null
    await rememberPin('ada', '2580')
    expect(box.size).toBe(0)
  })
})
