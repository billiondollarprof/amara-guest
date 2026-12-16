// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * testing-seed.mjs: put the made up demo data (supabase/seed/testing-demo.sql)
 * on the TESTING project, so every testing venue has guests, rooms, bills,
 * bookings, opinions and a menu to show (OPEN 57, the Rhema way).
 *
 * Usage: node scripts/testing-seed.mjs
 * Run by deploy.yml after the testing database changes. Safe to run again:
 * a venue that already has the demo data is left alone.
 *
 * Never: point this at the live project. The project is fixed below and
 * there is no way to pass another one.
 */
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// ===== 1. The testing project, and only it ===================================
const TESTING = 'nohdmnlvvadxcrfmyomi'
const LIVE = 'vsfrgbvcqcuhljdlwjze'
if (process.argv.length > 2) fail('This takes no arguments: it only ever seeds testing.')
if (TESTING === LIVE) fail('Testing and live must differ.')

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'proxy-injected'

function fail(message) {
  console.error(`FAIL: ${message}`)
  process.exit(1)
}

// ===== 2. Run the seed in one request ========================================
const query = readFileSync(join(ROOT, 'supabase/seed/testing-demo.sql'), 'utf8')
const response = await fetch(`https://api.supabase.com/v1/projects/${TESTING}/database/query`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query }),
})
const text = await response.text()
if (!response.ok) fail(`the seed answered ${response.status}: ${text.slice(0, 400)}`)

// ===== 3. Say what each venue now holds (counts only) ========================
console.log('Testing demo data, per venue:')
for (const row of JSON.parse(text)) console.log(`   ${JSON.stringify(row)}`)
