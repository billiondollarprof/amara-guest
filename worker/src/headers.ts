// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * headers.ts: the security headers every response from Amara Guest carries.
 *
 * Why: a strict Content Security Policy stops injected scripts, HSTS keeps
 * every visit on HTTPS, and no other site may frame our pages (BUILD.md
 * section 5, point 7).
 *
 * Never: loosen the policy for one page without writing why here.
 */

// 1. Where the pages may load things from. Supabase for data, Cloudflare's
//    Turnstile for the bot check, and our own address for everything else.
//    'wasm-unsafe-eval' lets our own picture converter run (web/lib/venues/
//    webp.ts): it allows compiled WebAssembly, never code from words.
//    Films are ours too; blob: because the landing page fetches its film whole
//    first (web/app/_home/Guests.tsx), and it is still our own file.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
  'frame-src https://challenges.cloudflare.com',
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ')

// 2. The full set, applied to every response. The camera is for our own pages
//    only: staff scan a TV's square code with it (tvs/ScanWindow.tsx).
export const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
}

// 3. Copies a response with the headers added. Responses from the static
//    files are read-only, so they are copied rather than changed.
//    A WebSocket's opening answer (101, the TVs' live line) goes as it is:
//    it carries no page, and copying it could lose the line.
export function withSecurityHeaders(response: Response): Response {
  if (response.status === 101) return response
  const copy = new Response(response.body, response)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    copy.headers.set(name, value)
  }
  return copy
}
