// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fingerprint, HOOK_STATUS } from './hooks'
import worker, { type Env } from './index'

const open = { limit: async () => ({ success: true }) } as unknown as RateLimit
function makeEnv(general: RateLimit = open): Env {
  return {
    ASSETS: { fetch: async () => new Response('page') } as unknown as Fetcher,
    LIMIT_GENERAL: general,
    LIMIT_PAIRING: open,
    LIMIT_OPINIONS: open,
    LIMIT_GUEST: general,
    LIMIT_TV: general,
    LIVE: undefined as unknown as DurableObjectNamespace,
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  }
}

// A stand-in database: records each call, answers what the test says.
type Call = { name: string; args: Record<string, unknown> }
function database(answer: unknown, status = 200) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    calls.push({ name: input.split('/rpc/')[1] ?? '', args: JSON.parse(String(init.body)) })
    return Response.json(answer, { status })
  })
  return calls
}
afterEach(() => vi.unstubAllGlobals())

const KEY = 'agh_' + '0123456789abcdef'.repeat(4)
const send = (body: unknown, key: string | null = KEY, method = 'POST') =>
  new Request('https://x/api/hooks/bookings', {
    method,
    headers: key === null ? {} : { authorization: `Bearer ${key}` },
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  })
const booking = { event: 'booking', id: 'RES-1', name: 'Ada Test', room: '204' }

describe('POST /api/hooks/bookings', () => {
  it('sends the key fingerprint and the message, never the key', async () => {
    const calls = database({ result: 'ok' })
    const res = await worker.fetch(send(booking), makeEnv())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ result: 'ok' })
    expect(calls).toHaveLength(1)
    expect(calls[0]?.name).toBe('hook_event')
    expect(calls[0]?.args).toEqual({ p_key_hash: await fingerprint(KEY), p_body: booking })
    expect(JSON.stringify(calls[0]?.args)).not.toContain(KEY)
  })
  it('makes the fingerprint the database makes (SHA-256 in hex)', async () => {
    expect(await fingerprint('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })
  it('turns away a missing or malformed key without asking the database', async () => {
    const calls = database({ result: 'ok' })
    for (const key of [null, '', 'agh_short', KEY.toUpperCase(), `${KEY}0`, "' or 1=1"]) {
      const res = await worker.fetch(send(booking, key), makeEnv())
      expect(res.status).toBe(401)
    }
    expect(calls).toHaveLength(0)
  })
  it('turns away junk, a list and a long body without asking the database', async () => {
    const calls = database({ result: 'ok' })
    expect((await worker.fetch(send('not json'), makeEnv())).status).toBe(400)
    expect((await worker.fetch(send([booking]), makeEnv())).status).toBe(400)
    expect((await worker.fetch(send('null'), makeEnv())).status).toBe(400)
    const long = { ...booking, name: 'x'.repeat(9000) }
    expect((await worker.fetch(send(long), makeEnv())).status).toBe(413)
    expect((await worker.fetch(send(booking, KEY, 'GET'), makeEnv())).status).toBe(405)
    expect(calls).toHaveLength(0)
  })
  it('drops the character Postgres cannot hold', async () => {
    const calls = database({ result: 'ok' })
    await worker.fetch(send('{"event":"cancel","id":"R\\u00001"}'), makeEnv())
    expect(calls[0]?.args.p_body).toEqual({ event: 'cancel', id: 'R1' })
  })
  it('gives each answer its status, and only the one word', async () => {
    for (const [word, status] of Object.entries(HOOK_STATUS)) {
      database({ result: word, name: 'Ada Test', phone: '+234' })
      const res = await worker.fetch(send(booking), makeEnv())
      expect(res.status).toBe(status)
      expect(await res.json()).toEqual({ result: word })
    }
  })
  it('a word it does not know is refused, and a database fault is a plain 500', async () => {
    database({ result: 'something new' })
    expect((await worker.fetch(send(booking), makeEnv())).status).toBe(409)
    database({ message: 'secret detail' }, 500)
    const res = await worker.fetch(send(booking), makeEnv())
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret detail')
  })
  it('is capped like every other route', async () => {
    const calls = database({ result: 'ok' })
    const shut = { limit: async () => ({ success: false }) } as unknown as RateLimit
    expect((await worker.fetch(send(booking), makeEnv(shut))).status).toBe(429)
    expect(calls).toHaveLength(0)
  })
})
