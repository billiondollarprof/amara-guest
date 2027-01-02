// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from './index'

const open = { limit: async () => ({ success: true }) } as unknown as RateLimit
function makeEnv(opinions: RateLimit = open): Env {
  return {
    ASSETS: { fetch: async () => new Response('page') } as unknown as Fetcher,
    LIMIT_GENERAL: open,
    LIMIT_PAIRING: open,
    LIMIT_OPINIONS: opinions,
    LIMIT_GUEST: open,
    LIMIT_TV: open,
    LIVE: undefined as unknown as DurableObjectNamespace,
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  }
}

// A stand-in database: records each call, answers what the test says.
type Call = { name: string; args: Record<string, unknown> }
function database(answer: unknown) {
  const calls: Call[] = []
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    calls.push({ name: input.split('/rpc/')[1] ?? '', args: JSON.parse(String(init.body)) })
    return Response.json(answer)
  })
  return calls
}
afterEach(() => vi.unstubAllGlobals())

const CODE = '0123456789abcdef0123456789abcdef'
const where = (c: string) => new Request(`https://x/api/opinions?c=${encodeURIComponent(c)}`)
const drop = (body: unknown) =>
  new Request('https://x/api/opinions', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

describe('GET /api/opinions', () => {
  it('says the venue and kind, and nothing else the database sends', async () => {
    database({ venue: 'The Palm Court', kind: 'hotel', already: false, phone: '+234' })
    const res = await worker.fetch(where(CODE), makeEnv())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      venue: 'The Palm Court',
      kind: 'hotel',
      already: false,
      asksRoom: false,
    })
  })
  it('is 404 for an unknown code, without asking the database for junk', async () => {
    const calls = database(null)
    expect((await worker.fetch(where(CODE), makeEnv())).status).toBe(404)
    expect((await worker.fetch(where("x' or 1=1"), makeEnv())).status).toBe(404)
    expect((await worker.fetch(where(''), makeEnv())).status).toBe(404)
    expect(calls).toHaveLength(1)
  })
})

describe('POST /api/opinions', () => {
  it('drops an opinion with the code, mood and note', async () => {
    const calls = database('ok')
    const res = await worker.fetch(drop({ code: CODE, mood: 4, note: 'Lovely 🌴' }), makeEnv())
    expect(res.status).toBe(200)
    expect(calls[0]).toEqual({
      name: 'opinion_drop',
      args: { p_code: CODE, p_mood: 4, p_note: 'Lovely 🌴', p_room: null },
    })
  })
  it('turns each refusal into its own status', async () => {
    for (const [word, status] of [
      ['already', 409],
      ['unknown', 404],
      ['busy', 429],
      ['bad', 400],
      ['something new', 404],
    ] as const) {
      database(word)
      const res = await worker.fetch(drop({ code: CODE, mood: 3 }), makeEnv())
      expect(res.status).toBe(status)
    }
  })
  it('refuses a bad mood, a bad code or junk before the database', async () => {
    const calls = database('ok')
    for (const body of [
      { code: CODE, mood: 0 },
      { code: CODE, mood: 6 },
      { code: CODE, mood: 2.5 },
      { code: CODE, mood: '5' },
      { code: CODE },
      { code: 'nope', mood: 5 },
      { mood: 5 },
      'not json',
      'null',
    ])
      expect((await worker.fetch(drop(body), makeEnv())).status).toBeGreaterThanOrEqual(400)
    expect(calls).toHaveLength(0)
  })
  it('refuses a huge body, and drops characters the database cannot hold', async () => {
    const calls = database('ok')
    const huge = drop({ code: CODE, mood: 5, note: 'x'.repeat(9000) })
    expect((await worker.fetch(huge, makeEnv())).status).toBe(413)
    await worker.fetch(drop({ code: CODE, mood: 5, note: 'a\u0000b' }), makeEnv())
    expect(calls[0]?.args.p_note).toBe('ab')
  })
  it('passes a room number only when it is words', async () => {
    const calls = database('ok')
    await worker.fetch(drop({ code: CODE, mood: 5, room: '204' }), makeEnv())
    await worker.fetch(drop({ code: CODE, mood: 5, room: { a: 1 } }), makeEnv())
    expect(calls.map((c) => c.args.p_room)).toEqual(['204', null])
  })
  it('never passes the database error on', async () => {
    vi.stubGlobal('fetch', async () => new Response('secret detail', { status: 500 }))
    const res = await worker.fetch(drop({ code: CODE, mood: 5 }), makeEnv())
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret')
  })
  it('uses the opinions rate limit', async () => {
    database('ok')
    const shut = { limit: async () => ({ success: false }) } as unknown as RateLimit
    expect((await worker.fetch(drop({ code: CODE, mood: 5 }), makeEnv(shut))).status).toBe(429)
  })
  it('refuses other methods', async () => {
    database('ok')
    const res = await worker.fetch(
      new Request('https://x/api/opinions', { method: 'PUT' }),
      makeEnv(),
    )
    expect(res.status).toBe(405)
  })
})
