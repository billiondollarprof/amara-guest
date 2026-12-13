// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * write-headers.mjs: writes web/public/_headers from the Worker's security
 * headers, before every build.
 *
 * Why: Cloudflare serves the screen files without running the Worker (that
 * keeps the free daily request allowance for the API). The _headers file
 * makes Cloudflare add the same security headers to those files. It is
 * written from worker/src/headers.ts itself, so the two can never drift.
 *
 * Never: edit web/public/_headers by hand. It is rewritten on each build.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
// Node 22 reads TypeScript directly, so this is the Worker's own list.
import { SECURITY_HEADERS } from '../worker/src/headers.ts'

// 1. Every path gets every header.
const lines = ['/*']
for (const [name, value] of Object.entries(SECURITY_HEADERS)) lines.push(`  ${name}: ${value}`)

// 2. Write it where Next.js copies public files into the build.
// A fresh clone has no web/public yet: everything in it is generated.
mkdirSync(new URL('../web/public/', import.meta.url), { recursive: true })
writeFileSync(new URL('../web/public/_headers', import.meta.url), lines.join('\n') + '\n')
console.log(`write-headers: ${lines.length - 1} headers written to web/public/_headers`)
