// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * write-offline.mjs: after the screens are built, writes web/out/sw.js: the
 * background script (web/offline-sw.js) with the list of the staff app's files.
 *
 * Why: the list must be exactly what was built, or a screen is missing with no
 * network. The mark beside each file changes only when the file does, so an
 * update fetches only what is new.
 *
 * Never: list the TV, the guest's own pages, the pictures, the big icons or the
 * converter for pictures: none of them is needed with no network, and each costs data.
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT = new URL('../web/out/', import.meta.url).pathname
const LEFT_OUT =
  /^\/(tv|o|404|_not-found|img|webp)(\/|\.|$)|^\/(_headers|version\.json|sw\.js|icon-.*\.png|index\.(html|txt)|__next\..*)$|\.(wasm|map)$/

// 1. Every file of the staff app, with a mark of what is in it.
const files = {}
let bytes = 0
for (const entry of readdirSync(OUT, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const full = join(entry.parentPath, entry.name)
  const path = `/${full.slice(OUT.length)}`
  if (LEFT_OUT.test(path)) continue
  const inside = readFileSync(full)
  bytes += inside.length
  files[path] = createHash('sha256').update(inside).digest('hex').slice(0, 12)
}

// 2. Into the script. A build with no screens in it is a mistake.
const EMPTY = '{} /* filled in by scripts/write-offline.mjs */'
const script = readFileSync(new URL('../web/offline-sw.js', import.meta.url), 'utf8')
if (!script.includes(EMPTY) || !files['/home/index.html'] || !files['/sign-in/index.html'])
  throw new Error('write-offline: the build or the script is not as expected')
writeFileSync(join(OUT, 'sw.js'), script.replace(EMPTY, JSON.stringify(files)))
console.log(
  `write-offline: ${Object.keys(files).length} files, ${(bytes / 1e6).toFixed(1)} MB before the server shrinks them`,
)
