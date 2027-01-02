// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from './index'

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

const CODE = '0123456789abcdef0123456789abcdef'
const DISH = '00000000-0000-0000-0000-0000000000d1'
const get = (c: string) => new Request(`https://x/api/guest?c=${encodeURIComponent(c)}`)
const post = (what: string, body: unknown) =>
  new Request(`https://x/api/guest/${what}`, {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })

describe('GET /api/guest', () => {
  it('gives the menu, the hotel and the room, and drops anything it was not asked for', async () => {
    database({
      kind: 'hotel',
      off: [],
      guest: true,
      asks: [],
      menu: [],
      departments: [],
      venue: 'The Palm Court',
      room: '101',
      currency: 'NGN',
      name: 'Ada',
      phone: '+234',
    })
    const res = await worker.fetch(get(CODE), env)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(Object.keys((await res.json()) as object).sort()).toEqual([
      'asks',
      'currency',
      'departments',
      'guest',
      'kind',
      'menu',
      'off',
      'room',
      'venue',
    ])
  })
  it('is 404 for a wrong code, without asking the database for junk', async () => {
    const calls = database(null)
    expect((await worker.fetch(get(CODE), env)).status).toBe(404)
    for (const junk of ['', "x' or 1=1", CODE + 'a'])
      expect((await worker.fetch(get(junk), env)).status).toBe(404)
    expect(calls).toHaveLength(1)
  })
})

describe('POST /api/guest/ask and /order', () => {
  it('passes only the code, the kind and the choice', async () => {
    const calls = database('ok')
    const res = await worker.fetch(
      post('ask', { code: CODE, kind: 'wake_up', choice: '07:00', room: '999', venue: 'x' }),
      env,
    )
    expect(res.status).toBe(200)
    expect(calls).toEqual([
      { name: 'guest_ask', args: { p_code: CODE, p_kind: 'wake_up', p_choice: '07:00' } },
    ])
  })
  it('passes only dish ids and counts, never a price', async () => {
    const calls = database('ok')
    const items = [{ dish: DISH, qty: 2, priceMinor: 1, name: 'free' }]
    const res = await worker.fetch(post('order', { code: CODE, items }), env)
    expect(await res.json()).toEqual({ result: 'ok' })
    expect(calls).toEqual([
      { name: 'guest_order', args: { p_code: CODE, p_items: [{ dish: DISH, qty: 2 }] } },
    ])
  })
  it('refuses junk before the database hears of it', async () => {
    const calls = database('ok')
    const status = async (what: string, body: unknown) =>
      (await worker.fetch(post(what, body), env)).status
    expect(await status('ask', { code: 'x', kind: 'towels' })).toBe(401)
    expect(await status('ask', { code: CODE, kind: 'DROP TABLE' })).toBe(400)
    expect(await status('ask', { code: CODE, kind: 'taxi', choice: 'soon please' })).toBe(400)
    expect(await status('order', { code: CODE, items: [] })).toBe(400)
    expect(await status('order', { code: CODE, items: [{ dish: DISH, qty: -1 }] })).toBe(400)
    expect(await status('order', { code: CODE, items: [{ dish: DISH, qty: 1.5 }] })).toBe(400)
    expect(await status('order', 'not json')).toBe(401)
    expect(await status('order', 'null')).toBe(401)
    expect(await status('order', 'x'.repeat(9000))).toBe(413)
    expect((await worker.fetch(new Request('https://x/api/guest/order'), env)).status).toBe(405)
    expect(calls).toHaveLength(0)
  })
  it("turns the database's word into a status, and an odd one into bad", async () => {
    for (const [word, status] of [
      ['no_guest', 409],
      ['sold_out', 409],
      ['busy', 429],
      ['asked', 200],
      ['constructor', 400],
    ] as const) {
      database(word)
      const res = await worker.fetch(post('ask', { code: CODE, kind: 'towels' }), env)
      expect(res.status).toBe(status)
    }
  })
})
