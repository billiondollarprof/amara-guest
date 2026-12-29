// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * limits.ts: caps on how often one address may call each kind of route.
 *
 * Why: the public routes (TV pairing, opinions, sign in, the webhook) can be
 * reached by anyone. A cap per address and per minute stops one person or
 * one bot from flooding a hotel or using up the free daily allowance
 * (BUILD.md section 5, point 5). Cloudflare's Rate Limiting binding counts
 * per Cloudflare location, so it slows abuse; the database's double-action
 * guard is what stops a repeat for certain.
 *
 * Never: rate limit by something the caller chooses freely (a name in the
 * body), only by the address Cloudflare saw, plus the route.
 */

// 1. Which limiter a route uses. The numbers live in wrangler.jsonc.
export type LimitKind = 'general' | 'pairing' | 'opinions' | 'guest'

export interface LimitBindings {
  LIMIT_GENERAL: RateLimit
  LIMIT_PAIRING: RateLimit
  LIMIT_OPINIONS: RateLimit
  LIMIT_GUEST: RateLimit
}

// 2. The route's kind, from its path.
// Every phone on a hotel's Wi-Fi comes from one address, so opening the page
// and ordering have a roomy cap of their own: a busy evening of phones never
// uses up the TVs' or the staff's. Dropping an opinion keeps its tight one.
export function limitKindFor(pathname: string, method = 'GET'): LimitKind {
  if (pathname.startsWith('/api/tv/pair')) return 'pairing'
  if (pathname.startsWith('/api/opinions')) return method === 'GET' ? 'guest' : 'opinions'
  if (pathname === '/api/guest' || pathname.startsWith('/api/guest/')) return 'guest'
  return 'general'
}

// 3. Checks the cap. Returns a 429 response when it is used up, or null
//    when the call may go ahead. If the limiter itself fails, the call goes
//    ahead: an outage of the counter must not lock every hotel out.
export async function checkLimit(
  env: LimitBindings,
  request: Request,
  pathname: string,
): Promise<Response | null> {
  const kind = limitKindFor(pathname, request.method)
  const limiter =
    kind === 'pairing'
      ? env.LIMIT_PAIRING
      : kind === 'opinions'
        ? env.LIMIT_OPINIONS
        : kind === 'guest'
          ? env.LIMIT_GUEST
          : env.LIMIT_GENERAL
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  try {
    const { success } = await limiter.limit({ key: `${kind}:${address}` })
    if (success) return null
  } catch {
    return null
  }
  return Response.json(
    { error: 'too_many_requests', message: 'Please wait a minute and try again.' },
    { status: 429, headers: { 'Retry-After': '60' } },
  )
}
