// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import worker, { type Env } from './index'

// A stand-in for Cloudflare's static files: answers every path with "page".
const env: Env = {
  ASSETS: { fetch: async () => new Response('page') } as unknown as Fetcher,
}

describe('worker routes', () => {
  it('answers the health check', async () => {
    const res = await worker.fetch(new Request('https://x/api/health'), env)
    expect(await res.json()).toEqual({ ok: true })
  })
  it('refuses an unknown api route', async () => {
    const res = await worker.fetch(new Request('https://x/api/nope'), env)
    expect(res.status).toBe(404)
  })
  it('serves screens from the static files', async () => {
    const res = await worker.fetch(new Request('https://x/app/'), env)
    expect(await res.text()).toBe('page')
  })
  it('puts the security headers on every response', async () => {
    for (const path of ['/api/health', '/api/nope', '/']) {
      const res = await worker.fetch(new Request(`https://x${path}`), env)
      expect(res.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'")
      expect(res.headers.get('Strict-Transport-Security')).toContain('max-age=')
      expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    }
  })
})
