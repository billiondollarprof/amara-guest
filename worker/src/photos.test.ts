// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { afterEach, describe, expect, it, vi } from 'vitest'
import worker, { type Env } from './index'
import { MAX_BYTES, pictureType } from './photos'

const open = { limit: async () => ({ success: true }) } as unknown as RateLimit

// A stand-in R2 bucket, in memory.
function bucket() {
  const files = new Map<string, { bytes: Uint8Array; type?: string }>()
  const fake = {
    files,
    put: async (
      key: string,
      bytes: Uint8Array,
      opts?: { httpMetadata?: { contentType?: string } },
    ) => {
      files.set(key, { bytes, type: opts?.httpMetadata?.contentType })
    },
    get: async (key: string) => {
      const f = files.get(key)
      return f ? { body: f.bytes, httpMetadata: { contentType: f.type } } : null
    },
    delete: async (keys: string[]) => {
      for (const k of keys) files.delete(k)
    },
  }
  return fake
}
function makeEnv(pictures = bucket()): Env {
  return {
    ASSETS: { fetch: async () => new Response('page') } as unknown as Fetcher,
    LIMIT_GENERAL: open,
    LIMIT_PAIRING: open,
    LIMIT_OPINIONS: open,
    LIMIT_GUEST: open,
    LIMIT_TV: open,
    LIVE: undefined as unknown as DurableObjectNamespace,
    SUPABASE_URL: 'https://db.test',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
    PICTURES: pictures as unknown as R2Bucket,
  }
}

const V = '11111111-1111-4111-8111-111111111111'
const P = '22222222-2222-4222-8222-222222222222'
const KEY = `venues/${V}/${P}`
const TICKET = 'a'.repeat(64)
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3])
const WEBP = new Uint8Array(
  [...'RIFF']
    .map((c) => c.charCodeAt(0))
    .concat(
      [0, 0, 0, 0],
      [...'WEBP'].map((c) => c.charCodeAt(0)),
    ),
)

// A stand-in database: photo_take gives KEY for TICKET once.
type Call = { name: string; args: Record<string, unknown> }
function database(listed: string[] = []) {
  const calls: Call[] = []
  let spent = false
  vi.stubGlobal('fetch', async (input: string, init: RequestInit) => {
    const name = input.split('/rpc/')[1] ?? ''
    const args = JSON.parse(String(init.body)) as Record<string, unknown>
    calls.push({ name, args })
    if (name === 'photo_take') {
      if (args.p_ticket !== TICKET || spent) return Response.json(null)
      spent = true
      return Response.json({ key: KEY, venue: V })
    }
    if (name === 'photo_ready') return Response.json(true)
    if (name === 'photo_cleanup_list') return Response.json(listed)
    if (name === 'photo_cleanup_done') return Response.json((args.p_keys as string[]).length)
    return Response.json(null)
  })
  return calls
}
afterEach(() => vi.unstubAllGlobals())

const put = (bytes: BodyInit, ticket = TICKET, headers: Record<string, string> = {}) =>
  new Request(`https://x/api/photos?t=${ticket}`, { method: 'PUT', body: bytes, headers })

describe('picture types', () => {
  it('knows JPEG, PNG and WebP by their first bytes, and nothing else', () => {
    expect(pictureType(JPEG)).toBe('image/jpeg')
    expect(pictureType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe('image/png')
    expect(pictureType(WEBP)).toBe('image/webp')
    expect(pictureType(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull()
    expect(pictureType(new Uint8Array([]))).toBeNull()
  })
})

describe('PUT /api/photos', () => {
  it('stores a picture under the database key, then marks it ready', async () => {
    const calls = database()
    const pictures = bucket()
    const res = await worker.fetch(put(JPEG), makeEnv(pictures))
    expect(res.status).toBe(200)
    expect(pictures.files.get(KEY)?.type).toBe('image/jpeg')
    expect(calls.map((c) => c.name)).toEqual(['photo_take', 'photo_ready'])
  })
  it('works once per ticket', async () => {
    database()
    const env = makeEnv()
    expect((await worker.fetch(put(JPEG), env)).status).toBe(200)
    expect((await worker.fetch(put(JPEG), env)).status).toBe(404)
  })
  it('refuses what is not a picture, without spending the ticket', async () => {
    const calls = database()
    const res = await worker.fetch(put('<svg onload=alert(1)>'), makeEnv())
    expect(res.status).toBe(415)
    expect(calls).toHaveLength(0)
  })
  it('refuses a picture over 6 MB, said or real', async () => {
    const calls = database()
    const big = new Uint8Array(MAX_BYTES + 1)
    big.set(JPEG)
    expect((await worker.fetch(put(big), makeEnv())).status).toBe(413)
    const lies = put(JPEG, TICKET, { 'content-length': String(40 * 1024 * 1024) })
    expect((await worker.fetch(lies, makeEnv())).status).toBe(413)
    expect(calls).toHaveLength(0)
  })
  it('refuses a malformed or unknown ticket', async () => {
    const calls = database()
    expect((await worker.fetch(put(JPEG, 'nope'), makeEnv())).status).toBe(404)
    expect((await worker.fetch(put(JPEG, 'b'.repeat(64)), makeEnv())).status).toBe(404)
    expect(calls.map((c) => c.name)).toEqual(['photo_take'])
  })
  it('says not set up without the bucket', async () => {
    database()
    const env = { ...makeEnv(), PICTURES: undefined }
    expect((await worker.fetch(put(JPEG), env)).status).toBe(503)
  })
})

describe('GET /api/photos/...', () => {
  it('serves a stored picture, kept a year', async () => {
    database()
    const pictures = bucket()
    pictures.files.set(KEY, { bytes: WEBP, type: 'image/webp' })
    const res = await worker.fetch(new Request(`https://x/api/photos/${KEY}`), makeEnv(pictures))
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('image/webp')
    expect(res.headers.get('cache-control')).toContain('immutable')
  })
  it('serves nothing but a picture key', async () => {
    database()
    for (const path of ['venues/../secret', 'other/x', `venues/${V}`, `venues/${V}/${P}/x`])
      expect(
        (await worker.fetch(new Request(`https://x/api/photos/${path}`), makeEnv())).status,
      ).toBe(404)
  })
})

describe('the nightly clean up', () => {
  it('deletes the listed pictures from R2, then from the database', async () => {
    const calls = database([KEY, 'not/a/picture'])
    const pictures = bucket()
    pictures.files.set(KEY, { bytes: JPEG })
    pictures.files.set('keep', { bytes: JPEG })
    await worker.scheduled?.({} as ScheduledController, makeEnv(pictures))
    expect(pictures.files.has(KEY)).toBe(false)
    expect(pictures.files.has('keep')).toBe(true)
    expect(calls.at(-1)).toEqual({ name: 'photo_cleanup_done', args: { p_keys: [KEY] } })
  })
})
