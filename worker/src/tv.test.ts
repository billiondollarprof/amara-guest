// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from './index'
import { hashToken, newToken } from './tv'

// A stand-in limiter that always allows.
const open = { limit: async () => ({ success: true }) } as unknown as RateLimit
function makeEnv(set = true): Env {
  return {
    ASSETS: { fetch: async () => new Response('page') } as unknown as Fetcher,
    LIMIT_GENERAL: open,
    LIMIT_PAIRING: open,
    LIMIT_OPINIONS: open,
    ...(set ? { SUPABASE_URL: 'https://db.test', SUPABASE_SECRET_KEY: 'sb_secret_test' } : {}),
  }
}

// A stand-in database: remembers which hashes asked, answers whoami.
type Call = { name: string; args: Record<string, string>; key: string | null }
function database(whoami: unknown[] = []) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const name = input.split('/rpc/')[1] ?? ''
    const args = JSON.parse(String(init.body)) as Record<string, string>
    calls.push({ name, args, key: new Headers(init.headers).get('apikey') })
    if (name === 'tv_start')
      return Response.json([{ code: 'ABCDEF', expires_at: '2026-12-14T03:00:00Z', paired: false }])
    return Response.json(whoami)
  })
  return calls
}
afterEach(() => vi.unstubAllGlobals())

const start = (body?: unknown) =>
  new Request('https://x/api/tv/pair/start', {
    method: 'POST',
    headers: { 'CF-Connecting-IP': '203.0.113.1' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
const me = (token: string) =>
  new Request('https://x/api/tv/me', { headers: { authorization: `Bearer ${token}` } })

describe('TV secrets', () => {
  it('are 43 url safe characters, different every time', () => {
    const a = newToken()
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(newToken()).not.toBe(a)
  })
  it('hash to 64 hex characters', async () => {
    expect(await hashToken('x')).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('POST /api/tv/pair/start', () => {
  it('gives a new TV a secret and a code, and sends only the hash', async () => {
    const calls = database()
    const res = await worker.fetch(start(), makeEnv())
    const body = (await res.json()) as { token: string; code: string }
    expect(body.code).toBe('ABCDEF')
    expect(body.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(calls[0]?.args.p_token_hash).toBe(await hashToken(body.token))
    expect(JSON.stringify(calls)).not.toContain(body.token)
    expect(calls[0]?.key).toBe('sb_secret_test')
    expect(res.headers.get('cache-control')).toBe('no-store')
  })
  it('keeps the secret a TV already has', async () => {
    database()
    const token = newToken()
    const res = await worker.fetch(start({ token }), makeEnv())
    expect(((await res.json()) as { token: string }).token).toBe(token)
  })
  it('replaces a malformed secret with a new one', async () => {
    database()
    const res = await worker.fetch(start({ token: 'short' }), makeEnv())
    expect(((await res.json()) as { token: string }).token).not.toBe('short')
  })
  it('refuses GET', async () => {
    database()
    const res = await worker.fetch(new Request('https://x/api/tv/pair/start'), makeEnv())
    expect(res.status).toBe(405)
  })
  it('says not set up, with no detail, when the keys are missing', async () => {
    const res = await worker.fetch(start(), makeEnv(false))
    expect(res.status).toBe(503)
  })
})

describe('GET /api/tv/me', () => {
  it('refuses a missing or malformed secret without asking the database', async () => {
    const calls = database()
    expect((await worker.fetch(me(''), makeEnv())).status).toBe(401)
    expect((await worker.fetch(me('x'.repeat(10)), makeEnv())).status).toBe(401)
    expect(calls.length).toBe(0)
  })
  it('refuses a secret the database does not know', async () => {
    database([])
    expect((await worker.fetch(me(newToken()), makeEnv())).status).toBe(401)
  })
  it('shows the code while waiting', async () => {
    database([{ paired: false, code: 'ABCDEF', code_expires_at: 'soon' }])
    const body = await (await worker.fetch(me(newToken()), makeEnv())).json()
    expect(body).toEqual({ paired: false, code: 'ABCDEF', expiresAt: 'soon' })
  })
  it('names the room once paired, and nothing else', async () => {
    database([
      {
        paired: true,
        venue_id: 'v1',
        venue_name: 'Hotel A',
        room_id: 'r1',
        room_number: '101',
        room_name: null,
      },
    ])
    const body = await (await worker.fetch(me(newToken()), makeEnv())).json()
    expect(body).toEqual({
      paired: true,
      venue: { name: 'Hotel A' },
      room: { number: '101', name: null },
    })
  })
  it('hides a database failure behind a plain 500', async () => {
    vi.stubGlobal('fetch', async () => new Response('boom with detail', { status: 500 }))
    const res = await worker.fetch(me(newToken()), makeEnv())
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('boom')
  })
})
