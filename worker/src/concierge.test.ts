// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from './index'
import { hashToken } from './tv'

const open = { limit: async () => ({ success: true }) } as unknown as RateLimit
const env: Env = {
  ASSETS: { fetch: async () => new Response('page') } as unknown as Fetcher,
  LIMIT_GENERAL: open,
  LIMIT_PAIRING: open,
  LIMIT_OPINIONS: open,
  LIMIT_GUEST: open,
  LIMIT_TV: open,
  LIVE: undefined as unknown as DurableObjectNamespace,
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SECRET_KEY: 'sb_secret_test',
}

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

const TOKEN = 'A'.repeat(43)
const offer = (token = TOKEN) =>
  new Request('https://x/api/tv/concierge', { headers: { authorization: `Bearer ${token}` } })
const ask = (body: unknown, token = TOKEN) =>
  new Request('https://x/api/tv/ask', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

describe('GET /api/tv/concierge', () => {
  it('gives the offer for the TV by its hash, and nothing else the database sends', async () => {
    const departments = [{ job: 'bar', name: 'Pool Bar', dial: '3' }]
    const calls = database({
      kind: 'hotel',
      off: ['taxi'],
      guest: true,
      asks: [],
      room: 'x',
      departments,
    })
    const res = await worker.fetch(offer(), env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      kind: 'hotel',
      off: ['taxi'],
      guest: true,
      asks: [],
      menu: [],
      departments,
      code: null,
    })
    expect(calls[0]).toEqual({
      name: 'tv_concierge',
      args: { p_token_hash: await hashToken(TOKEN) },
    })
  })
  it('is 401 for an unknown or malformed TV, without asking for junk', async () => {
    const calls = database(null)
    expect((await worker.fetch(offer(), env)).status).toBe(401)
    expect((await worker.fetch(offer('short'), env)).status).toBe(401)
    expect(calls).toHaveLength(1)
  })
})

describe('POST /api/tv/ask', () => {
  it('asks with the kind and the choice, never a room', async () => {
    const calls = database('ok')
    const res = await worker.fetch(ask({ kind: 'wake_up', choice: '06:30', room: '101' }), env)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ result: 'ok' })
    expect(calls[0]!.args).toEqual({
      p_token_hash: await hashToken(TOKEN),
      p_kind: 'wake_up',
      p_choice: '06:30',
    })
  })
  it('passes the database word on with a fitting status', async () => {
    for (const [word, status] of [
      ['asked', 200],
      ['no_guest', 409],
      ['off', 409],
      ['busy', 429],
      ['unknown', 401],
      ['bad', 400],
      ['something new', 400],
    ] as const) {
      database(word)
      const res = await worker.fetch(ask({ kind: 'towels' }), env)
      expect(res.status).toBe(status)
    }
  })
  it('refuses free text, a bad body or a GET before the database', async () => {
    const calls = database('ok')
    for (const body of [
      { kind: 'towels', choice: 'please bring 9 towels' },
      { kind: "x' or 1=1" },
      { kind: 'towels', choice: 5 },
      'not json',
      {},
    ])
      expect((await worker.fetch(ask(body), env)).status).toBe(400)
    expect((await worker.fetch(new Request('https://x/api/tv/ask'), env)).status).toBe(405)
    expect(calls).toHaveLength(0)
  })
})

const DISH = '0b6f4c3e-1a2b-4c5d-8e9f-0a1b2c3d4e5f'
const order = (body: unknown, token = TOKEN) =>
  new Request('https://x/api/tv/order', {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

describe('POST /api/tv/order', () => {
  it('passes the menu to the TV', async () => {
    const menu = [{ id: DISH, section: 'Mains', name: 'Jollof rice', priceMinor: 450000 }]
    database({ kind: 'hotel', off: [], guest: true, asks: [], menu })
    expect(((await (await worker.fetch(offer(), env)).json()) as { menu: unknown }).menu).toEqual(
      menu,
    )
  })
  it('orders with dish ids and counts only, never a price', async () => {
    const calls = database('ok')
    const res = await worker.fetch(
      order({ items: [{ dish: DISH, qty: 2, price: 1, name: 'free' }], room: '101' }),
      env,
    )
    expect(res.status).toBe(200)
    expect(calls[0]).toEqual({
      name: 'tv_order',
      args: { p_token_hash: await hashToken(TOKEN), p_items: [{ dish: DISH, qty: 2 }] },
    })
  })
  it('says sold_out when a dish went off the menu', async () => {
    database('sold_out')
    const res = await worker.fetch(order({ items: [{ dish: DISH, qty: 1 }] }), env)
    expect(res.status).toBe(409)
    expect(await res.json()).toEqual({ result: 'sold_out' })
  })
  it('refuses a bad order before the database', async () => {
    const calls = database('ok')
    for (const body of [
      { items: [] },
      { items: [{ dish: 'Jollof rice', qty: 1 }] },
      { items: [{ dish: DISH, qty: 0 }] },
      { items: [{ dish: DISH, qty: 21 }] },
      { items: [{ dish: DISH, qty: 1.5 }] },
      { items: [{ dish: DISH, qty: '2' }] },
      { items: Array.from({ length: 21 }, () => ({ dish: DISH, qty: 1 })) },
      { items: 'everything' },
      'not json',
    ])
      expect((await worker.fetch(order(body), env)).status).toBe(400)
    expect((await worker.fetch(new Request('https://x/api/tv/order'), env)).status).toBe(405)
    expect(calls).toHaveLength(0)
  })
})
