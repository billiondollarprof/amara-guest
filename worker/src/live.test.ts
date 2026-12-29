// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from './index'
import { fingerprint } from './hooks'
import { keyFromProtocols, VenueLine } from './live'
import { hashToken } from './tv'

const VENUE = '11111111-2222-4333-8444-555555555555'
const OTHER = '99999999-2222-4333-8444-555555555555'
const PERSON = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const TV_KEY = 'ab'.repeat(32)
const HOOK_KEY = 'agh_' + '0123456789abcdef'.repeat(4)
const open = { limit: async () => ({ success: true }) } as unknown as RateLimit

// A stand-in venue line: records which venue was reached and what was asked.
type Reached = { venue: string; path: string; headers: Record<string, string> }
function makeEnv() {
  const reached: Reached[] = []
  const LIVE = {
    idFromName: (name: string) => name,
    get: (id: string) => ({
      fetch: async (input: string, init: RequestInit = {}) => {
        reached.push({
          venue: id,
          path: new URL(input).pathname,
          headers: Object.fromEntries(new Headers(init.headers).entries()),
        })
        return Response.json({ told: 2 })
      },
    }),
  } as unknown as DurableObjectNamespace
  const env: Env = {
    ASSETS: { fetch: async () => new Response('page') } as unknown as Fetcher,
    LIMIT_GENERAL: open,
    LIMIT_PAIRING: open,
    LIMIT_OPINIONS: open,
    LIMIT_GUEST: open,
    LIMIT_TV: open,
    LIVE,
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  }
  return { env, reached }
}

// A stand-in database and sign in service.
type Call = { name: string; args: Record<string, unknown> }
function backend(answers: Record<string, unknown>, user: string | null = PERSON) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (input: string, init: RequestInit = {}) => {
    if (input.endsWith('/auth/v1/user')) {
      const auth = new Headers(init.headers).get('authorization')
      if (!user || auth !== 'Bearer good.session.token1234567890')
        return new Response('', { status: 401 })
      return Response.json({ id: user })
    }
    const name = input.split('/rpc/')[1] ?? ''
    calls.push({ name, args: JSON.parse(String(init.body)) })
    return Response.json(answers[name] ?? null)
  })
  return calls
}
afterEach(() => vi.unstubAllGlobals())

const line = (protocols: string | null, upgrade = 'websocket') =>
  new Request('https://x.test/api/tv/live', {
    headers: { upgrade, ...(protocols ? { 'sec-websocket-protocol': protocols } : {}) },
  })
const nudgeReq = (venueId: unknown, token = 'good.session.token1234567890') =>
  new Request('https://x.test/api/tv/nudge', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ venueId }),
  })

describe('the TV live line', () => {
  it('reads the key only from "amara-tv, <key>"', () => {
    expect(keyFromProtocols(`amara-tv, ${TV_KEY}`)).toBe(TV_KEY)
    expect(keyFromProtocols(TV_KEY)).toBeNull()
    expect(keyFromProtocols(`other, ${TV_KEY}`)).toBeNull()
    expect(keyFromProtocols(`amara-tv, ${TV_KEY.toUpperCase()}`)).toBeNull()
    expect(keyFromProtocols(`amara-tv, ${TV_KEY}, more`)).toBeNull()
    expect(keyFromProtocols(null)).toBeNull()
  })

  it('joins a paired TV to its own venue, sending its fingerprint, never the key', async () => {
    const { env, reached } = makeEnv()
    const calls = backend({ tv_live_venue: VENUE })
    const res = await worker.fetch(line(`amara-tv, ${TV_KEY}`), env)
    expect(res.status).toBe(200) // the stand-in line answers 200; the real one 101
    expect(calls).toEqual([
      { name: 'tv_live_venue', args: { p_token_hash: await hashToken(TV_KEY) } },
    ])
    expect(reached).toHaveLength(1)
    expect(reached[0]?.venue).toBe(VENUE)
    expect(reached[0]?.path).toBe('/connect')
    expect(JSON.stringify(reached[0]?.headers)).not.toContain(TV_KEY)
  })

  it('turns away a TV that is unknown, unpaired, keyless or not a WebSocket', async () => {
    const { env, reached } = makeEnv()
    backend({ tv_live_venue: null })
    expect((await worker.fetch(line(`amara-tv, ${TV_KEY}`), env)).status).toBe(401)
    expect((await worker.fetch(line(null), env)).status).toBe(401)
    expect((await worker.fetch(line(`amara-tv, nope`), env)).status).toBe(401)
    expect((await worker.fetch(line(`amara-tv, ${TV_KEY}`, ''), env)).status).toBe(426)
    expect(reached).toHaveLength(0)
  })

  it('lets someone who works at the venue nudge its TVs', async () => {
    const { env, reached } = makeEnv()
    const calls = backend({ tv_nudge_venue: true })
    const res = await worker.fetch(nudgeReq(VENUE.toUpperCase()), env)
    expect(await res.json()).toEqual({ ok: true })
    expect(calls).toEqual([{ name: 'tv_nudge_venue', args: { p_user: PERSON, p_venue: VENUE } }])
    expect(reached.map((r) => [r.venue, r.path])).toEqual([[VENUE, '/nudge']])
  })

  it('refuses a nudge from a stranger, a bad token or for another venue', async () => {
    const { env, reached } = makeEnv()
    backend({ tv_nudge_venue: false })
    expect((await worker.fetch(nudgeReq(OTHER), env)).status).toBe(403)
    expect((await worker.fetch(nudgeReq(VENUE, 'forged.token.value123456789'), env)).status).toBe(
      401,
    )
    expect((await worker.fetch(nudgeReq(VENUE, ''), env)).status).toBe(401)
    expect((await worker.fetch(nudgeReq('not a venue'), env)).status).toBe(400)
    const get = new Request('https://x.test/api/tv/nudge')
    expect((await worker.fetch(get, env)).status).toBe(405)
    expect(reached).toHaveLength(0)
  })

  it('nudges the venue after a booking system check in or out, and only then', async () => {
    const hook = (event: string) =>
      new Request('https://x.test/api/hooks/bookings', {
        method: 'POST',
        headers: { authorization: `Bearer ${HOOK_KEY}` },
        body: JSON.stringify({ event, id: 'R1' }),
      })
    const { env, reached } = makeEnv()
    const calls = backend({ hook_event: { result: 'ok' }, hook_live_venue: VENUE })
    for (const event of ['check_in', 'check_out', 'booking', 'cancel']) {
      expect((await worker.fetch(hook(event), env)).status).toBe(200)
    }
    expect(reached.map((r) => r.path)).toEqual(['/nudge', '/nudge'])
    const asked = calls.filter((c) => c.name === 'hook_live_venue')
    expect(asked).toHaveLength(2)
    expect(asked[0]?.args).toEqual({ p_key_hash: await fingerprint(HOOK_KEY) })

    const refused = makeEnv()
    backend({ hook_event: { result: 'room_occupied' }, hook_live_venue: VENUE })
    expect((await worker.fetch(hook('check_in'), refused.env)).status).toBe(409)
    expect(refused.reached).toHaveLength(0)
  })

  it('keeps a check in that worked, even when the line fails', async () => {
    const { env } = makeEnv()
    env.LIVE = {
      idFromName: () => {
        throw new Error('down')
      },
    } as unknown as DurableObjectNamespace
    backend({ hook_event: { result: 'ok' }, hook_live_venue: VENUE })
    const res = await worker.fetch(
      new Request('https://x.test/api/hooks/bookings', {
        method: 'POST',
        headers: { authorization: `Bearer ${HOOK_KEY}` },
        body: JSON.stringify({ event: 'check_in', id: 'R1' }),
      }),
      env,
    )
    expect(await res.json()).toEqual({ result: 'ok' })
  })
})

describe('the venue line object', () => {
  it('answers ping itself, and sends only "look" to every TV', async () => {
    const auto: unknown[] = []
    vi.stubGlobal(
      'WebSocketRequestResponsePair',
      class {
        constructor(
          public req: string,
          public res: string,
        ) {
          auto.push([req, res])
        }
      },
    )
    const sent: string[] = []
    const good = { send: (m: string) => sent.push(m) }
    const gone = {
      send: () => {
        throw new Error('closed')
      },
    }
    const state = {
      setWebSocketAutoResponse: () => {},
      getWebSockets: () => [good, gone, good],
    } as unknown as DurableObjectState
    const obj = new VenueLine(state)
    expect(auto).toEqual([['ping', 'pong']])
    const res = await obj.fetch(new Request('https://live.internal/nudge', { method: 'POST' }))
    expect(await res.json()).toEqual({ told: 2 })
    expect(sent).toEqual(['look', 'look'])
    expect((await obj.fetch(new Request('https://live.internal/other'))).status).toBe(404)
  })
})
