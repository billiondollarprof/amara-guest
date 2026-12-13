// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * index.ts: the Amara Guest Worker. It only routes: each route lives in its
 * own file (BUILD.md section 4).
 *
 * Why: one small program on Cloudflare handles everything a static page
 * cannot do alone. The screens themselves are served as files.
 *
 * Never: talk to Supabase with the service key before the caller is checked.
 */
import { withSecurityHeaders } from './headers'

// 1. What the Worker is given by Cloudflare (wrangler.jsonc).
export interface Env {
  ASSETS: Fetcher
}

// 2. The routes. Anything not under /api/ is a screen file.
async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url)
  if (url.pathname === '/api/health') {
    return Response.json({ ok: true })
  }
  if (url.pathname.startsWith('/api/')) {
    return Response.json({ error: 'not_found' }, { status: 404 })
  }
  return env.ASSETS.fetch(request)
}

// 3. Every response leaves with the security headers.
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return withSecurityHeaders(await route(request, env))
  },
} satisfies ExportedHandler<Env>
