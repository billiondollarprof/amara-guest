// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { contactRoute, DAY_MAX, type ContactEnv } from './contact'
import { limitKindFor } from './limits'

// A bucket with one object, which refuses a save over somebody else's.
function bucket() {
  let held: { text: string; etag: string } | null = null
  let turn = 0
  return {
    get: async () => held && { etag: held.etag, text: async () => held!.text },
    put: async (_key: string, text: string, { onlyIf }: R2PutOptions) => {
      const asked = onlyIf as { etagMatches?: string }
      if (held ? asked.etagMatches !== held.etag : asked.etagMatches) return null
      held = { text, etag: String(++turn) }
      return {}
    },
  } as unknown as R2Bucket
}
const good = {
  name: 'Ada',
  place: 'The Grand Palm',
  kind: 'Restaurant',
  country: 'NG',
  reach: 'ada@palm.test',
}
let env: ContactEnv
let mails: { body: Record<string, unknown>; key: string }[]
const send = (body: unknown, more: RequestInit = {}) => {
  const url = new URL('https://amaraguest.com/api/contact')
  const request = new Request(url, {
    method: 'POST',
    headers: { Origin: url.origin },
    body: typeof body === 'string' ? body : JSON.stringify(body),
    ...more,
  })
  return contactRoute(request, url, env) as Promise<Response>
}
beforeEach(() => {
  env = { RESEND_KEY: 'k', CONTACT_TO: 'us@stellaxafe.test', PICTURES: bucket() }
  mails = []
  vi.stubGlobal('fetch', async (_to: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>
    mails.push({
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
      key: headers['Idempotency-Key']!,
    })
    return new Response('{}')
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('the form on the landing page', () => {
  it('sends what they wrote to us, and the reply goes to them', async () => {
    expect((await send({ ...good, note: 'We have 40 tables' })).status).toBe(200)
    const { body } = mails[0]!
    expect(body.to).toEqual(['us@stellaxafe.test'])
    expect(body.reply_to).toBe('ada@palm.test')
    expect(body.subject).toBe('The Grand Palm would like to see amaraGUEST')
    for (const part of ['Ada', 'Kind: Restaurant', 'Country: Nigeria', 'We have 40 tables'])
      expect(body.text).toContain(part)
  })
  it('takes a phone number too, and then sets no reply address', async () => {
    expect((await send({ ...good, reach: '+234 (0) 801 234 5678' })).status).toBe(200)
    expect(mails[0]!.body.reply_to).toBeUndefined()
  })
  it('asks for a name, a place and a way to answer', async () => {
    const wrong = [
      { name: ' ' },
      { place: '' },
      { reach: 'call me' },
      { reach: '12345' },
      { name: 7 },
    ]
    for (const part of wrong) expect((await send({ ...good, ...part })).status).toBe(400)
    for (const junk of ['{', 'null', '[]', '"x"']) expect((await send(junk)).status).toBe(400)
    expect(mails).toHaveLength(0)
  })
  it('never lets the form choose who gets it, or add lines of its own', async () => {
    await send({
      ...good,
      to: 'x@y.test',
      from: 'x@y.test',
      name: 'Ada\r\nBcc: x@y.test\nPlace: Z',
    })
    const { body } = mails[0]!
    expect(body.to).toEqual(['us@stellaxafe.test'])
    expect(String(body.text).match(/^Place:/gm)).toHaveLength(1)
    expect(String(body.text)).not.toMatch(/^Bcc:/m)
    for (const reach of ['a@b.test, c@d.test', 'A <a@b.test>', 'a@b.test\r\nBcc: c@d.test'])
      expect((await send({ ...good, reach })).status).toBe(400)
  })
  it('sends the same message once, and a different one again', async () => {
    await send(good)
    await send(good)
    await send({ ...good, note: 'And a bar' })
    expect(mails[0]!.key).toBe(mails[1]!.key)
    expect(mails[2]!.key).not.toBe(mails[0]!.key)
  })
  it('stops for the day, so the sign in codes keep their share', async () => {
    const all = await Promise.all(
      Array.from({ length: 6 }, (_, i) => send({ ...good, note: `${i}` })),
    )
    const quick = all.filter((r) => r.status === 200).length
    for (let i = quick; i < DAY_MAX; i++) expect((await send(good)).status).toBe(200)
    expect((await send(good)).status).toBe(503)
    expect(mails).toHaveLength(DAY_MAX)
  })
  it('sends nothing for a bot, for another site, or for a very long message', async () => {
    expect((await send({ ...good, website: 'x' })).status).toBe(200)
    expect((await send(good, { headers: { Origin: 'https://other.test' } })).status).toBe(403)
    expect((await send(good, { headers: {} })).status).toBe(403)
    expect((await send({ ...good, note: 'x'.repeat(7000) })).status).toBe(413)
    expect(mails).toHaveLength(0)
  })
  it('says so when it could not be sent', async () => {
    vi.stubGlobal('fetch', async () => new Response('no', { status: 422 }))
    expect((await send(good)).status).toBe(503)
    vi.stubGlobal('fetch', async () => Promise.reject(new Error('down')))
    expect((await send({ ...good, note: 'again' })).status).toBe(503)
    env.RESEND_KEY = undefined
    expect((await send(good)).status).toBe(503)
  })
  it('has the tight cap', () => {
    expect(limitKindFor('/api/contact', 'POST')).toBe('opinions')
  })
})
