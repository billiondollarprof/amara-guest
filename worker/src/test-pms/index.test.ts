// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import pms, { cleanMessage, type PmsEnv } from './index'
import { SCRIPT } from './page'

const KEY = 'agh_' + '0123456789abcdef'.repeat(4)
type Sent = { url: string; auth: string | null; body: unknown }

// A stand-in testing Worker: records what reached it, answers what the test says.
function makeEnv(answer: unknown = { result: 'ok' }, status = 200, allowed = true) {
  const sent: Sent[] = []
  const env: PmsEnv = {
    HOOK: {
      fetch: async (req: Request) => {
        sent.push({ url: req.url, auth: req.headers.get('authorization'), body: await req.json() })
        return Response.json(answer, { status })
      },
    } as unknown as Fetcher,
    LIMIT_SEND: { limit: async () => ({ success: allowed }) } as unknown as RateLimit,
  }
  return { env, sent }
}
const post = (body: unknown) =>
  new Request('https://pms.test/send', { method: 'POST', body: JSON.stringify(body) })

describe('the test booking system', () => {
  it('serves its page and script under a strict policy', async () => {
    const { env } = makeEnv()
    const page = await pms.fetch(new Request('https://pms.test/'), env)
    expect(page.status).toBe(200)
    expect(await page.text()).toContain('Test booking system')
    expect(page.headers.get('content-security-policy')).toContain("script-src 'self'")
    const script = await pms.fetch(new Request('https://pms.test/app.js'), env)
    expect(script.headers.get('content-type')).toContain('javascript')
    expect((await pms.fetch(new Request('https://pms.test/other'), env)).status).toBe(404)
  })

  it('sends a booking to the hook with the key as a booking system would', async () => {
    const { env, sent } = makeEnv({ result: 'ok' })
    const message = {
      event: 'booking',
      id: ' R1 ',
      name: 'Test Guest',
      room: '101',
      room_type: ' Deluxe ',
      extra: 'x',
    }
    const res = await pms.fetch(post({ key: KEY, message }), env)
    expect(await res.json()).toEqual({ status: 200, result: 'ok' })
    expect(sent).toHaveLength(1)
    expect(sent[0]?.url).toContain('/api/hooks/bookings')
    expect(sent[0]?.auth).toBe(`Bearer ${KEY}`)
    expect(sent[0]?.body).toEqual({
      event: 'booking',
      id: 'R1',
      name: 'Test Guest',
      room: '101',
      room_type: 'Deluxe',
    })
  })

  it('passes back the hook’s status and word, and nothing else', async () => {
    const { env } = makeEnv({ result: 'room_booked', name: 'Test Guest' }, 409)
    const res = await pms.fetch(post({ key: KEY, message: { event: 'booking', id: 'R1' } }), env)
    expect(await res.json()).toEqual({ status: 409, result: 'room_booked' })
    const odd = makeEnv({ result: '<b>x</b>' }, 200)
    const res2 = await pms.fetch(
      post({ key: KEY, message: { event: 'cancel', id: 'R1' } }),
      odd.env,
    )
    expect(await res2.json()).toEqual({ status: 200, result: 'no_answer' })
  })

  it('refuses a key that is not a key, and sends nothing', async () => {
    const { env, sent } = makeEnv()
    for (const key of ['', 'agh_123', `Bearer ${KEY}`, KEY.toUpperCase(), 42]) {
      const res = await pms.fetch(post({ key, message: { event: 'cancel', id: 'R1' } }), env)
      expect(await res.json()).toEqual({ status: 400, result: 'bad_key' })
    }
    expect(sent).toHaveLength(0)
  })

  it('refuses an unknown event, a missing reference and junk', async () => {
    const { env, sent } = makeEnv()
    for (const message of [{ event: 'delete', id: 'R1' }, { event: 'cancel' }, [], 'x', null]) {
      const res = await pms.fetch(post({ key: KEY, message }), env)
      expect((await res.json()) as unknown).toEqual({ status: 400, result: 'bad_form' })
    }
    const junk = new Request('https://pms.test/send', { method: 'POST', body: '{not json' })
    expect((await pms.fetch(junk, env)).status).toBe(400)
    expect(sent).toHaveLength(0)
  })

  it('slows down a caller who sends too much', async () => {
    const { env, sent } = makeEnv({ result: 'ok' }, 200, false)
    const res = await pms.fetch(post({ key: KEY, message: { event: 'cancel', id: 'R1' } }), env)
    expect(res.status).toBe(429)
    expect(sent).toHaveLength(0)
  })

  it('cuts every field to 200 characters and drops what is not text', () => {
    const long = 'a'.repeat(500)
    expect(cleanMessage({ event: 'booking', id: long, room: 101 })).toEqual({
      event: 'booking',
      id: 'a'.repeat(200),
    })
  })

  it('never writes an answer onto the page as code', () => {
    expect(SCRIPT).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/)
    expect(SCRIPT).not.toMatch(/localStorage|sessionStorage|document\.cookie/)
  })
})
