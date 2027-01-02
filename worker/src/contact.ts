// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * contact.ts: the form on the landing page, sent to us as an email.
 *
 *   POST /api/contact  { name, place, kind, reach, country, note }
 *                      200 sent, 400 something is missing, 429 too many,
 *                      503 it could not be sent (the page then opens WhatsApp,
 *                      already written).
 *
 * Why: Anthony, 2027-01-02: "If they fill the form, automatically send it" to
 * him. The visitor presses once and does not need an email app.
 *
 * It goes through the same Resend account as the sign in codes, which sends at
 * most 100 a day for free. So a form pressed by a bot must never use that up:
 * a few a minute for one address (limits.ts), DAY_MAX a day for everybody, and
 * the same message twice in a day is one email (Resend's Idempotency-Key).
 *
 * Never: keep what they wrote, put it in a log, send it to an address from the
 * form, or say it was sent when it was not.
 */
import { countryCode, countryNames, SITE } from '@amara/shared'

export interface ContactEnv {
  /** Resend's key, a Worker secret set by .github/workflows/deploy.yml. */
  RESEND_KEY?: string
  /** Where the form goes (wrangler.jsonc). */
  CONTACT_TO?: string
  PICTURES?: R2Bucket
}

const MAX_BODY = 6000
export const DAY_MAX = 40
const SENDER = 'amaraGUEST <no-reply@amaraguest.com>'
const COUNT = 'contact/today'
const KINDS = ['Hotel', 'Hotel with a restaurant', 'Restaurant', 'Lounge or bar']
const no = (error: string, status: number) =>
  Response.json({ error }, { status, headers: { 'cache-control': 'no-store' } })

// ===== 1. What they wrote, as plain words ====================================
// One line each: a new line in a name could otherwise pass for another field.
const line = (value: unknown, most: number) =>
  typeof value === 'string'
    ? value
        .replace(/\p{C}+/gu, ' ')
        .trim()
        .slice(0, most)
        .trim()
    : ''
const isEmail = (words: string) =>
  /^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[a-z]{2,}$/i.test(words)
// An email, or a number with at least seven digits in it.
const canReach = (words: string) =>
  isEmail(words) || (/^[+\d][\d\s().-]*$/.test(words) && words.replace(/\D/g, '').length >= 7)

// ===== 2. How many went today, for everybody =================================
// One small object in the pictures' bucket: the day and a count, nothing of
// theirs. Two at the same moment: the second asks again.
async function underToday(bucket: R2Bucket): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10)
  for (let go = 0; go < 4; go++) {
    const had = await bucket.get(COUNT)
    const [was, n] = had ? (await had.text()).split(' ') : []
    const sent = was === day ? Number(n) || 0 : 0
    if (sent >= DAY_MAX) return false
    const saved = await bucket.put(COUNT, `${day} ${sent + 1}`, {
      onlyIf: had ? { etagMatches: had.etag } : { etagDoesNotMatch: '*' },
    })
    if (saved) return true
  }
  return false
}

// ===== 3. The route ==========================================================
export async function contactRoute(
  request: Request,
  url: URL,
  env: ContactEnv,
): Promise<Response | null> {
  if (url.pathname !== '/api/contact') return null
  if (request.method !== 'POST') return no('method', 405)
  // Only from our own page.
  if (request.headers.get('Origin') !== url.origin) return no('elsewhere', 403)
  if (!env.RESEND_KEY || !env.CONTACT_TO || !env.PICTURES) return no('not_set_up', 503)
  const text = await request.text()
  if (text.length > MAX_BODY) return no('too_long', 413)
  let sent: Record<string, unknown> = {}
  try {
    const body: unknown = JSON.parse(text)
    if (body && typeof body === 'object') sent = body as Record<string, unknown>
  } catch {
    return no('bad', 400)
  }
  // A box people never see: only a bot fills it. It is told nothing.
  if (line(sent.website, 10)) return Response.json({ ok: true })

  const name = line(sent.name, 60)
  const place = line(sent.place, 60)
  const reach = line(sent.reach, 120)
  if (!name || !place || !canReach(reach)) return no('bad', 400)
  const kind = KINDS.find((k) => k === sent.kind) ?? 'Not said'
  const code = countryCode(sent.country)
  const country = countryNames().find((c) => c.code === code)?.name ?? 'Not said'
  const note = line(sent.note, 1000)

  if (!(await underToday(env.PICTURES))) return no('full', 503)
  const body = JSON.stringify({
    from: SENDER,
    to: [env.CONTACT_TO],
    ...(isEmail(reach) ? { reply_to: reach } : {}),
    subject: `${url.origin === SITE ? '' : 'Testing: '}${place} would like to see amaraGUEST`,
    text: [
      `${name} filled in the form on the amaraGUEST page.`,
      '',
      `Name: ${name}`,
      `Place: ${place}`,
      `Kind: ${kind}`,
      `Country: ${country}`,
      `Reach them on: ${reach}`,
      ...(note ? ['', 'They wrote:', note] : []),
      '',
      isEmail(reach)
        ? 'Press reply and your answer goes to them.'
        : 'They gave a phone number, so call or write to them there.',
    ].join('\n'),
  })
  const day = new Date().toISOString().slice(0, 10)
  const print = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(day + body))
  const key = [...new Uint8Array(print)].map((b) => b.toString(16).padStart(2, '0')).join('')
  const answer = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': key,
    },
    body,
  }).catch(() => null)
  if (!answer?.ok) {
    console.error('contact: not sent', answer?.status ?? 'no answer')
    return no('not_sent', 503)
  }
  return Response.json({ ok: true }, { headers: { 'cache-control': 'no-store' } })
}
