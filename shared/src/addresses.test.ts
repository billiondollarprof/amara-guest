// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { APP, appAddress, guestAddress, rightPlace, sameSite, SITE, STAFF, TV } from './addresses'

const at = (address: string) => rightPlace(new URL(address))
const OTHERS = [
  'https://amaraguest.stellaxafe.com',
  'https://amaraguest-testing.stellaxafe.com',
  'https://testing.amaraguest.com',
  'https://amara-guest.billiondollarprof.workers.dev',
  'http://localhost:3000',
]

describe('rightPlace', () => {
  it('opens each address on its own page', () => {
    expect(at(`${SITE}/`)).toBeNull()
    expect(at(`${APP}/`)).toBe(`${APP}/home/`)
    expect(at(`${TV}/`)).toBe(`${TV}/tv/`)
    expect(at('https://www.amaraguest.com/o/?c=1')).toBe(`${SITE}/o/?c=1`)
  })
  it('goes to https first', () => {
    expect(at('http://amaraguest.com/')).toBe(`${SITE}/`)
    expect(at('http://amaraguest.com/home/')).toBe(`${APP}/home/`)
  })
  it('sends staff to the app, a TV to the TV, a guest to the site', () => {
    expect(at(`${SITE}/sign-in/`)).toBe(`${APP}/sign-in/`)
    expect(at(`${TV}/tvs/?code=KMRTXH`)).toBe(`${APP}/tvs/?code=KMRTXH`)
    expect(at(`${SITE}/tv/`)).toBe(`${TV}/tv/`)
    expect(at(`${APP}/o/`)).toBe(`${SITE}/o/`)
  })
  it('never goes round and round, and never leaves our addresses', () => {
    for (const from of [SITE, APP, TV, 'https://www.amaraguest.com'])
      for (const path of [
        '',
        'o/',
        'tv/',
        'nothing/',
        '/evil.example/',
        ...STAFF.map((s) => `${s}/`),
      ]) {
        const to = at(`${from}/${path}`)
        if (!to) continue
        expect([SITE, APP, TV]).toContain(new URL(to).origin)
        expect(at(to), to).toBeNull()
      }
  })
  it('leaves every other address alone', () => {
    for (const other of OTHERS)
      for (const path of ['/', '/home/', '/tv/', '/o/']) expect(at(other + path)).toBeNull()
  })
})

describe('the addresses', () => {
  it('leads to the right one from ours, and stays put on the others', () => {
    for (const here of [SITE, TV, APP, OTHERS[0]!]) {
      expect(appAddress(here)).toBe(APP)
      expect(guestAddress(here)).toBe(SITE)
    }
    for (const here of OTHERS.slice(1)) expect(appAddress(here)).toBe(here)
  })
  it('never mixes testing with live', () => {
    expect(sameSite(TV, APP)).toBe(true)
    for (const other of OTHERS.slice(1)) expect(sameSite(other, APP), other).toBe(false)
    expect(sameSite('https://app.amaraguest.com.evil.example', APP)).toBe(false)
  })
  it('knows every staff screen, and Cloudflare asks the Worker about each', () => {
    const at = (path: string) => new URL(`../../${path}`, import.meta.url)
    const folders = readdirSync(at('web/app/(staff)/(app)'), { withFileTypes: true })
      .filter((f) => f.isDirectory() && !f.name.startsWith('_'))
      .map((f) => f.name)
    expect([...STAFF].sort()).toEqual([...folders, 'sign-in'].sort())
    const cloudflare = readFileSync(at('wrangler.jsonc'), 'utf8')
    for (const page of ['', 'tv/', 'o/', ...STAFF.map((s) => `${s}/`)])
      expect(cloudflare.split(`"/${page}"`).length - 1, page).toBe(2)
  })
})
