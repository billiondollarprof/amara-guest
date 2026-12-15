// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * index.ts: the Amara Guest Worker. It only routes: each route lives in its
 * own file (BUILD.md section 4).
 *
 * Why: one small program on Cloudflare handles everything a static page
 * cannot do alone. Screen files are served by Cloudflare without running
 * this Worker (wrangler.jsonc, run_worker_first only for /api/*).
 *
 * Never: talk to Supabase with the service key before the caller is checked,
 * or send an error's details to the caller.
 */
import { withSecurityHeaders } from './headers'
import { checkLimit, type LimitBindings } from './limits'
import { opinionsRoute } from './opinions'
import { cleanUpPhotos, photosRoute, type PhotosEnv } from './photos'
import { tvRoute, type TvEnv } from './tv'

// 1. What the Worker is given by Cloudflare (wrangler.jsonc).
export interface Env extends LimitBindings, TvEnv, PhotosEnv {
  ASSETS: Fetcher
}

// 2. The API routes. Each new route gets its own file and one line here.
async function api(request: Request, url: URL, env: Env): Promise<Response> {
  if (url.pathname === '/api/health') {
    return Response.json({ ok: true })
  }
  const tv = await tvRoute(request, url, env)
  if (tv) return tv
  const opinions = await opinionsRoute(request, url, env)
  if (opinions) return opinions
  const photos = await photosRoute(request, url, env)
  if (photos) return photos
  return Response.json({ error: 'not_found' }, { status: 404 })
}

// 3. Every request: screen files go straight to the files; API calls are
//    capped first. Any unexpected error becomes a plain 500 with no detail.
async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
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

// 4. Every response leaves with the security headers.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return withSecurityHeaders(await route(request, env))
  },
  // 5. Every night (wrangler.jsonc, triggers): the pictures clean up.
  async scheduled(_controller: ScheduledController, env: Env): Promise<void> {
    const gone = await cleanUpPhotos(env)
    console.log('pictures cleaned up', gone)
  },
} satisfies ExportedHandler<Env>
