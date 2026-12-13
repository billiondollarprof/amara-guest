// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * supabase-migrate.mjs: put the repo's migrations on a Supabase project,
 * then run the database tests there inside a transaction that is undone.
 *
 * Why: every migration reaches Supabase testing first, then live, the same
 * way each time, so no agent types SQL into a dashboard.
 *
 * Usage:
 *   node scripts/supabase-migrate.mjs testing        apply and test
 *   node scripts/supabase-migrate.mjs testing --dry  only list what is missing
 *   node scripts/supabase-migrate.mjs live --live    live needs both words
 *
 * The key is never in this file. The session's network proxy adds it to
 * requests to api.supabase.com (or SUPABASE_ACCESS_TOKEN, in GitHub).
 *
 * Never: apply a migration to live that testing does not already have, or
 * run an undo file here. Undo files are for throwaway databases only.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

// ===== 1. Which project ======================================================
const PROJECTS = { testing: 'nohdmnlvvadxcrfmyomi', live: 'vsfrgbvcqcuhljdlwjze' }
const target = process.argv[2]
const dry = process.argv.includes('--dry')
if (!(target in PROJECTS)) fail('Say testing or live.')
if (target === 'live' && !process.argv.includes('--live')) fail('Live needs --live as well.')

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TOKEN = process.env.SUPABASE_ACCESS_TOKEN || 'proxy-injected'

function fail(message) {
  console.error(`FAIL: ${message}`)
  process.exit(1)
}

// ===== 2. Talking to the Management API ======================================
async function api(ref, path, body) {
  const response = await fetch(`https://api.supabase.com/v1/projects/${ref}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  if (!response.ok) fail(`${path} answered ${response.status}: ${text.slice(0, 400)}`)
  return text ? JSON.parse(text) : null
}

const applied = async (ref) => new Set((await api(ref, '/database/migrations')).map((m) => m.name))

// ===== 3. What the repo has, oldest first ====================================
const migrations = readdirSync(join(ROOT, 'supabase/migrations'))
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => ({ name: f.replace(/\.sql$/, ''), file: join(ROOT, 'supabase/migrations', f) }))

// ===== 4. Apply what is missing ==============================================
const ref = PROJECTS[target]
const done = await applied(ref)
const missing = migrations.filter((m) => !done.has(m.name))

if (target === 'live') {
  const onTesting = await applied(PROJECTS.testing)
  const notTested = missing.filter((m) => !onTesting.has(m.name))
  if (notTested.length) fail(`not on testing yet: ${notTested.map((m) => m.name).join(', ')}`)
}

console.log(`${target}: ${done.size} applied, ${missing.length} to apply`)
for (const m of missing) {
  console.log(`   ${dry ? 'would apply' : 'apply'}: ${m.name}`)
  if (!dry)
    await api(ref, '/database/migrations', { name: m.name, query: readFileSync(m.file, 'utf8') })
}
if (dry) process.exit(0)

// ===== 5. Run the tests there, then undo them ================================
// psql's own lines (\set, \echo) are dropped; each test file already wraps
// itself in begin and rollback, so nothing it makes is kept.
const tests = readdirSync(join(ROOT, 'supabase/tests'))
  .filter((f) => /^\d+.*\.sql$/.test(f))
  .sort()
for (const f of tests) {
  const sql = readFileSync(join(ROOT, 'supabase/tests', f), 'utf8')
    .split('\n')
    .filter((line) => !line.startsWith('\\'))
    .join('\n')
  await api(ref, '/database/query', { query: sql })
  console.log(`   tests passed: ${f}`)
}
console.log(`${target}: every migration applied and every test passed`)
