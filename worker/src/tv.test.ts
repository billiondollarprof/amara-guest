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
    LIMIT_GUEST: open,
    LIMIT_TV: open,
    LIVE: undefined as unknown as DurableObjectNamespace,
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
      welcome: null,
    })
  })
  it('passes on a welcome that is due: the stay, the name and the visit, never a phone', async () => {
    const calls = database([
      {
        paired: true,
        venue_name: 'Hotel A',
        room_number: '101',
        room_name: null,
        welcome_stay_id: '11111111-2222-3333-4444-555555555555',
        welcome_name: 'Ada Test',
        welcome_visit: 3,
        phone: '+2348030000000',
      },
    ])
    const body = (await (await worker.fetch(me(newToken()), makeEnv())).json()) as {
      welcome: unknown
    }
    expect(calls[0]?.name).toBe('tv_now')
    expect(body.welcome).toEqual({
      stayId: '11111111-2222-3333-4444-555555555555',
      name: 'Ada Test',
      visit: 3,
    })
    expect(JSON.stringify(body)).not.toContain('+234')
  })
  it('hides a database failure behind a plain 500', async () => {
    vi.stubGlobal('fetch', async () => new Response('boom with detail', { status: 500 }))
    const res = await worker.fetch(me(newToken()), makeEnv())
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('boom')
  })
})

const seen = (token: string, body: unknown, method = 'POST') =>
  new Request('https://x/api/tv/welcome/seen', {
    method,
    headers: { authorization: `Bearer ${token}` },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  })

describe('POST /api/tv/welcome/seen', () => {
  const stayId = '11111111-2222-3333-4444-555555555555'
  it('marks the stay with the hash of the secret, never the secret', async () => {
    vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
      expect(input).toContain('/rpc/tv_welcome_seen')
      const args = JSON.parse(String(init.body)) as Record<string, string>
      expect(args.p_stay_id).toBe(stayId)
      expect(args.p_token_hash).toBe(await hashToken(token))
      return Response.json(true)
    })
    const token = newToken()
    const body = await (await worker.fetch(seen(token, { stayId }), makeEnv())).json()
    expect(body).toEqual({ ok: true })
  })
  it('says ok false when the database refuses (another room, already shown)', async () => {
    vi.stubGlobal('fetch', async () => Response.json(false))
    const body = await (await worker.fetch(seen(newToken(), { stayId }), makeEnv())).json()
    expect(body).toEqual({ ok: false })
  })
  it('refuses a bad secret, a bad stay and a GET without asking the database', async () => {
    const calls = database()
    expect((await worker.fetch(seen('nope', { stayId }), makeEnv())).status).toBe(401)
    expect((await worker.fetch(seen(newToken(), { stayId: "1' or 1=1" }), makeEnv())).status).toBe(
      400,
    )
    expect((await worker.fetch(seen(newToken(), null), makeEnv())).status).toBe(400)
    expect((await worker.fetch(seen(newToken(), {}, 'GET'), makeEnv())).status).toBe(405)
    expect(calls.length).toBe(0)
  })
})

describe('GET /api/tv/show', () => {
  const show = (token: string, method = 'GET') =>
    new Request('https://x/api/tv/show', { method, headers: { authorization: `Bearer ${token}` } })
  it('passes on what the database gives the TV, asked with the hash only', async () => {
    const menu = {
      kind: 'restaurant',
      thankYouMinutes: 60,
      currency: 'NGN',
      dishes: [{ section: 'Mains', name: 'Jollof rice', priceMinor: 600000, note: null }],
    }
    const token = newToken()
    vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
      expect(input).toContain('/rpc/tv_show')
      expect(JSON.parse(String(init.body))).toEqual({ p_token_hash: await hashToken(token) })
      return Response.json(menu)
    })
    const res = await worker.fetch(show(token), makeEnv())
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual(menu)
  })
  it('says unknown for a TV the database does not know or has not paired', async () => {
    vi.stubGlobal('fetch', async () => Response.json(null))
    expect((await worker.fetch(show(newToken()), makeEnv())).status).toBe(401)
  })
  it('refuses a bad secret and a POST without asking the database', async () => {
    const calls = database()
    expect((await worker.fetch(show('nope'), makeEnv())).status).toBe(401)
    expect((await worker.fetch(show(newToken(), 'POST'), makeEnv())).status).toBe(405)
    expect(calls.length).toBe(0)
  })
})
