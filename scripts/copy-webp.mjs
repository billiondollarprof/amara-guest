// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * copy-webp.mjs: puts the WebP encoder of @jsquash/webp (Apache-2.0,
 * unchanged, with its licence) at /webp/, before every build.
 *
 * Why: an iPhone cannot make WebP by itself (web/lib/venues/webp.ts). Put
 * through our build the encoder never finished starting, so the page loads it
 * from our own address as it is.
 *
 * Never: commit web/public/webp. It is copied from the installed package.
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

// 1. Where npm put the package: beside the whole project, or inside web.
const from = dirname(
  createRequire(new URL('../web/package.json', import.meta.url)).resolve(
    '@jsquash/webp/package.json',
  ),
)
const to = new URL('../web/public/webp/', import.meta.url).pathname
mkdirSync(to, { recursive: true })

// 2. The encoder, its program, and the licence it comes with.
for (const file of ['webp_enc.js', 'webp_enc.wasm'])
  copyFileSync(join(from, 'codec/enc', file), join(to, file))
if (existsSync(join(from, 'LICENSE'))) copyFileSync(join(from, 'LICENSE'), join(to, 'LICENSE'))
console.log('copy-webp: the WebP encoder is at /webp/')
