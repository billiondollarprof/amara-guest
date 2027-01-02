// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import worker, { type Env } from './index'
import { limitKindFor } from './limits'

// A stand-in limiter that allows a set number of calls per key.
function limiter(max: number): RateLimit {
  const counts = new Map<string, number>()
  return {
    limit: async ({ key }: { key: string }) => {
      const n = (counts.get(key) ?? 0) + 1
      counts.set(key, n)
      return { success: n <= max }
    },
  } as RateLimit
}
// A stand-in for Cloudflare's static files: answers every path with "page".
function makeEnv(max = 100): Env {
  return {
    ASSETS: { fetch: async () => new Response('page') } as unknown as Fetcher,
    LIMIT_GENERAL: limiter(max),
    LIMIT_PAIRING: limiter(max),
    LIMIT_OPINIONS: limiter(max),
    LIMIT_GUEST: limiter(max),
    LIMIT_TV: limiter(max),
    LIVE: undefined as unknown as DurableObjectNamespace,
  }
}
const from = (path: string, ip = '203.0.113.1') =>
  new Request(`https://x${path}`, { headers: { 'CF-Connecting-IP': ip } })

describe('worker routes', () => {
  it('answers the health check', async () => {
    const res = await worker.fetch(from('/api/health'), makeEnv())
    expect(await res.json()).toEqual({ ok: true })
  })
  it('tells the landing page which country Cloudflare saw, and no more', async () => {
    const at = async (country?: string) => {
      const request = Object.assign(from('/api/country'), { cf: { country, city: 'Lagos' } })
      return (await worker.fetch(request, makeEnv())).json()
    }
    expect(await at('NG')).toEqual({ country: 'NG' })
    for (const odd of ['XX', 'T1', undefined]) expect(await at(odd)).toEqual({ country: null })
  })
  it('refuses an unknown api route', async () => {
    const res = await worker.fetch(from('/api/nope'), makeEnv())
    expect(res.status).toBe(404)
  })
  it('serves screens from the static files', async () => {
    const res = await worker.fetch(from('/app/'), makeEnv())
    expect(await res.text()).toBe('page')
  })
  it('puts the security headers on every response', async () => {
    for (const path of ['/api/health', '/api/nope', '/']) {
      const res = await worker.fetch(from(path), makeEnv())
      expect(res.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
      expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=')
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    }
  })
})

describe('rate limits', () => {
  it('sends each route to its own limiter', () => {
    expect(limitKindFor('/api/tv/pair/start')).toBe('pairing')
    expect(limitKindFor('/api/tv/me')).toBe('tv')
    expect(limitKindFor('/api/tv/live')).toBe('tv')
    expect(limitKindFor('/api/tv/nudge', 'POST')).toBe('general')
    expect(limitKindFor('/api/opinions', 'POST')).toBe('opinions')
    expect(limitKindFor('/api/opinions', 'GET')).toBe('guest')
    expect(limitKindFor('/api/guest')).toBe('guest')
    expect(limitKindFor('/api/guest/order', 'POST')).toBe('guest')
    expect(limitKindFor('/api/health')).toBe('general')
  })
  it('answers 429 once an address uses up its cap, with the headers on', async () => {
    const env = makeEnv(2)
    expect((await worker.fetch(from('/api/health'), env)).status).toBe(200)
    expect((await worker.fetch(from('/api/health'), env)).status).toBe(200)
    const third = await worker.fetch(from('/api/health'), env)
    expect(third.status).toBe(429)
    expect(third.headers.get('Retry-After')).toBe('60')
    expect(third.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })
  it('counts each address on its own', async () => {
    const env = makeEnv(1)
    expect((await worker.fetch(from('/api/health', '1.1.1.1'), env)).status).toBe(200)
    expect((await worker.fetch(from('/api/health', '2.2.2.2'), env)).status).toBe(200)
  })
  it('never limits screen files', async () => {
    const env = makeEnv(0)
    expect((await worker.fetch(from('/'), env)).status).toBe(200)
  })
  it('lets calls through if the limiter itself fails', async () => {
    const env = makeEnv()
    env.LIMIT_GENERAL = { limit: async () => Promise.reject(new Error('down')) } as RateLimit
    expect((await worker.fetch(from('/api/health'), env)).status).toBe(200)
  })
})

// The prefetch files: "%21" is asked for by its real name "!", so
// Cloudflare's files do not redirect round and round (2026-12-15).
describe('prefetch files', () => {
  it('asks the files for "!" when the browser wrote "%21"', async () => {
    const asked: string[] = []
    const env = makeEnv()
    env.ASSETS = {
      fetch: async (r: Request) => (asked.push(new URL(r.url).pathname), new Response('page')),
    } as unknown as Fetcher
    const path = '/rooms/__next.%21KHN0YWZmKQ.%21KGFwcCk.rooms.__PAGE__.txt?_rsc=abc'
    const res = await worker.fetch(from(path), env)
    expect(res.status).toBe(200)
    expect(asked).toEqual(['/rooms/__next.!KHN0YWZmKQ.!KGFwcCk.rooms.__PAGE__.txt'])
  })
  it('leaves every other path as it came', async () => {
    const { prefetchName } = await import('./index')
    expect(prefetchName(new URL('https://x/rooms/__next.!KH.txt'))).toBeNull()
    expect(prefetchName(new URL('https://x/a%21b/'))).toBeNull()
  })
})
