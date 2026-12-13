// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * check-repo.mjs: the repository rules that a linter does not know.
 *
 * Why: Anthony's rules for Amara Guest (CLAUDE.md), checked on every
 * `npm run verify`, so they hold without anyone remembering them:
 *   1. no file over 500 lines,
 *   2. a copyright line at the top of every source file,
 *   3. no secret in any file,
 *   4. no em or en dash in anything a person reads on a screen,
 *   5. only permissive licences in the packages we ship.
 *
 * Never: add a file to a skip list to get green. Fix the file.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = new URL('..', import.meta.url).pathname
const problems = []

// 1. Every file git knows about, committed or new, minus deleted ones.
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
  cwd: ROOT,
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => f && existsSync(join(ROOT, f)))

const SOURCE = /\.(ts|tsx|mjs|js|css|sql|kt)$/
const SCREEN = /^web\/.*\.tsx$|^shared\/src\/(?!.*\.test\.).*\.ts$/
const SECRET_PATTERNS = [
  /sbp_[0-9a-f]{40}/, // Supabase personal access token
  /sb_secret_[A-Za-z0-9_-]{20,}/, // Supabase secret key
  /eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/, // a signed JWT
  /cfat_[A-Za-z0-9]{20,}/, // Cloudflare account token
  /-----BEGIN (RSA |EC )?PRIVATE KEY-----/,
  /AKIA[0-9A-Z]{16}/, // AWS key
  /SX-[A-Z0-9]{4}-[A-Z0-9]{4}(?<!SX-XXXX-XXXX)/, // a real access code
]

for (const file of files) {
  const text = readFileSync(join(ROOT, file), 'utf8')
  const lines = text.split('\n')

  // 2. Rule 1: 500 lines at most, for code and docs alike.
  if (lines.length > 500 && !file.endsWith('package-lock.json')) {
    problems.push(`${file}: ${lines.length} lines, the limit is 500. Split it (skill split-file).`)
  }

  // 3. Rule 2: the copyright line in the first 3 lines of a source file.
  if (
    SOURCE.test(file) &&
    !lines.slice(0, 3).join('\n').includes('StellaXafe Technologies Limited')
  ) {
    problems.push(`${file}: no copyright line at the top.`)
  }

  // 4. Rule 3: nothing that looks like a secret.
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(text)) problems.push(`${file}: looks like it holds a secret (${pattern}).`)
  }

  // 5. Rule 4: no em or en dash in screen code or shared copy.
  if (SCREEN.test(file) && /[–—]/.test(text)) {
    problems.push(`${file}: has an em or en dash. Use a comma, a colon or a full stop.`)
  }
}

// 6. Rule 5: licences of the packages the web app and the Worker ship.
// CC-BY-4.0 is allowed for data only (caniuse-lite, the browser support
// table Next.js reads at build time): it asks for credit, given in
// THIRD-PARTY.md, and never forces our code open.
const ALLOWED =
  /^(MIT|ISC|Apache-2\.0|BSD-2-Clause|BSD-3-Clause|0BSD|BlueOak-1\.0\.0|CC0-1\.0|CC-BY-4\.0)$/
function licenceOf(name) {
  const path = join(ROOT, 'node_modules', name, 'package.json')
  if (!existsSync(path)) return null
  const pkg = JSON.parse(readFileSync(path, 'utf8'))
  return {
    licence: String(pkg.license ?? pkg.licenses?.[0]?.type ?? 'UNKNOWN'),
    deps: pkg.dependencies ?? {},
  }
}
const seen = new Set()
const queue = []
for (const ws of ['web', 'worker', 'shared']) {
  const pkg = JSON.parse(readFileSync(join(ROOT, ws, 'package.json'), 'utf8'))
  queue.push(...Object.keys(pkg.dependencies ?? {}))
}
while (queue.length) {
  const name = queue.shift()
  if (seen.has(name) || name.startsWith('@amara/')) continue
  seen.add(name)
  const info = licenceOf(name)
  if (!info) continue
  const ok = info.licence
    .replace(/[()]/g, '')
    .split(/ OR /)
    .some((one) => ALLOWED.test(one.trim()))
  if (!ok)
    problems.push(`package ${name}: licence "${info.licence}" is not on the permissive list.`)
  queue.push(...Object.keys(info.deps))
}

// 7. The result.
if (problems.length) {
  console.error(
    `check-repo: ${problems.length} problem(s)\n` + problems.map((p) => `  - ${p}`).join('\n'),
  )
  process.exit(1)
}
console.log(
  `check-repo: ${files.length} files and ${seen.size} shipped packages checked, all clean`,
)
