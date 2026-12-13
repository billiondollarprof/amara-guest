// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * next.config.ts: how Next.js builds Amara Guest's screens.
 *
 * Why: the screens are built as plain static files (output: 'export'), so
 * Cloudflare serves them to any number of people at no cost. All server work
 * lives in the Worker in /worker, never in Next.js (Rhema's shape).
 *
 * Never: add a Next.js feature that needs a server (server actions, API
 * routes, request-time rendering). The build fails on purpose if you do.
 */
import { writeFileSync } from 'node:fs'
import type { NextConfig } from 'next'

// 1. Which build this is. An open app that finds a newer id in
//    /version.json knows a new version went live.
const BUILD_ID = process.env.GITHUB_SHA ?? process.env.BUILD_ID ?? 'local'
writeFileSync(
  new URL('./public/version.json', import.meta.url),
  JSON.stringify({ build: BUILD_ID }),
)

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: BUILD_ID },
  output: 'export',
  // 2. Every page is a folder with its own index.html.
  trailingSlash: true,
  // 3. There is no image server in a static build.
  images: { unoptimized: true },
  // 4. shared/ is TypeScript source, so Next.js compiles it too.
  transpilePackages: ['@amara/shared'],
}

export default nextConfig
