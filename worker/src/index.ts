// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * index.ts: the amaraGUEST Worker. It only routes: each route lives in its
 * own file (BUILD.md section 4).
 *
 * Why: one small program on Cloudflare handles everything a static page
 * cannot do alone. Screen files are served by Cloudflare without running
 * this Worker (wrangler.jsonc, run_worker_first), except /api/* and the
 * screens' prefetch files (section 3).
 *
 * Never: talk to Supabase with the service key before the caller is checked,
 * or send an error's details to the caller.
 */
import { countryCode, rightPlace } from '@amara/shared'
import { withSecurityHeaders } from './headers'
import { checkLimit, type LimitBindings } from './limits'
import { conciergeRoute } from './concierge'
import { contactRoute, type ContactEnv } from './contact'
import { guestRoute } from './guest'
import { hooksRoute } from './hooks'
import { liveRoute, VenueLine, type LiveEnv } from './live'
import { opinionsRoute } from './opinions'
import { cleanUpPhotos, photosRoute, type PhotosEnv } from './photos'
import { tvRoute, type TvEnv } from './tv'

// 1. What the Worker is given by Cloudflare (wrangler.jsonc).
export interface Env extends LimitBindings, TvEnv, PhotosEnv, LiveEnv, ContactEnv {
  ASSETS: Fetcher
}

// 2. The API routes. Each new route gets its own file and one line here.
async function api(request: Request, url: URL, env: Env): Promise<Response> {
  if (url.pathname === '/api/health') {
    return Response.json({ ok: true })
  }
  // Where the visitor is, as Cloudflare saw it, for the landing page's list of
  // countries. Nothing is kept.
  if (url.pathname === '/api/country') {
    const country = countryCode(request.cf?.country)
    return Response.json({ country }, { headers: { 'cache-control': 'private, no-store' } })
  }
  const contact = await contactRoute(request, url, env)
  if (contact) return contact
  const tv = await tvRoute(request, url, env)
  if (tv) return tv
  const concierge = await conciergeRoute(request, url, env)
  if (concierge) return concierge
  const guest = await guestRoute(request, url, env)
  if (guest) return guest
  const live = await liveRoute(request, url, env)
  if (live) return live
  const opinions = await opinionsRoute(request, url, env)
  if (opinions) return opinions
  const photos = await photosRoute(request, url, env)
  if (photos) return photos
  const hooks = await hooksRoute(request, url, env)
  if (hooks) return hooks
  return Response.json({ error: 'not_found' }, { status: 404 })
}

// 3. The screens' prefetch files are named with "!" (Next.js writes a
//    route group such as (staff) as "!" and its name in base64). A browser
//    asks for them with "!" written as "%21"; Cloudflare's files answer that
//    with a redirect to "!", which the browser writes as "%21" again, round
//    and round (seen on testing, 2026-12-15). So these come here first and
//    are asked for by their real name.
export function prefetchName(url: URL): URL | null {
  if (!url.pathname.includes('/__next.') || !/%21/i.test(url.pathname)) return null
  const real = new URL(url)
  real.pathname = url.pathname.replace(/%21/gi, '!')
  return real
}

// 4. Every request: screen files go straight to the files; API calls are
//    capped first. Any unexpected error becomes a plain 500 with no detail.
async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  // A page opened on the wrong one of our addresses goes to the right one
  // (shared/src/addresses.ts). Not for good (302): the plan may still move.
  const right = request.method === 'GET' ? rightPlace(url) : null
  if (right) return new Response(null, { status: 302, headers: { Location: right } })
  const prefetch = prefetchName(url)
  if (prefetch) return env.ASSETS.fetch(new Request(prefetch, request))
  if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
  const limited = await checkLimit(env, request, url.pathname)
  if (limited) return limited
  try {
    return await api(request, url, env)
  } catch (error) {
    console.error('api error', url.pathname, error instanceof Error ? error.name : 'unknown')
    return Response.json({ error: 'server_error' }, { status: 500 })
  }
}

// The venue's Durable Object, holding its TVs' live lines (live.ts).
export { VenueLine }

// 5. Every response leaves with the security headers.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return withSecurityHeaders(await route(request, env))
  },
  // 6. Every night (wrangler.jsonc, triggers): the pictures clean up.
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    const gone = await cleanUpPhotos(env)
    console.log('pictures cleaned up', gone)
  },
} satisfies ExportedHandler<Env>
