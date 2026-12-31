// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * web/offline-sw.js: the background script (service worker) that keeps the
 * staff app itself on the device, so it opens with no network.
 *
 * Why: Anthony, 2026-12-31: "most of the things that could have worked offline
 * should also work offline". Without this a refresh with no network is the
 * browser's own error page, whatever the app has saved.
 *
 * How: scripts/write-offline.mjs copies this file into the build with the list
 * of the app's files and a mark of what is in each. Only what changed is
 * fetched again, and one that was cut off goes on from where it stopped.
 * The network is asked first for a page, so a new version shows at once.
 *
 * Never: keep a guest's or a hotel's data here (lib/offline/copies.ts does,
 * scrambled); touch the TV, the guest's own pages, the API or the database;
 * answer for a file that is not in the list.
 */
const FILES = {} /* filled in by scripts/write-offline.mjs */
const STORE = 'amara-guest-files'
const PATIENCE_MS = 4000

const keyOf = (path) => new URL(`${path}?kept=${FILES[path]}`, self.location).href
// The file an address is for: /home/ is /home/index.html, and Next.js names
// some files with "!", which a browser writes as "%21".
function fileOf(url) {
  const path = url.pathname.replace(/%21/gi, '!')
  if (path.endsWith('/')) return `${path}index.html`
  return FILES[path] || !FILES[`${path}/index.html`] ? path : `${path}/index.html`
}

// ===== 1. Keep the files =====================================================
async function keepAll() {
  const store = await caches.open(STORE)
  const have = new Set((await store.keys()).map((kept) => kept.url))
  const missing = Object.keys(FILES).filter((path) => !have.has(keyOf(path)))
  // Four at a time, so a slow phone still answers the person using it.
  const next = missing[Symbol.iterator]()
  await Promise.all(
    [1, 2, 3, 4].map(async () => {
      for (const path of next) {
        const answer = await fetch(path, { cache: 'no-cache' })
        if (!answer.ok) throw new Error(`${path} ${answer.status}`)
        // A page the server sent on from another address may not be opened again.
        const clean = answer.redirected
          ? new Response(await answer.blob(), { headers: answer.headers })
          : answer
        await store.put(keyOf(path), clean)
      }
    }),
  )
}
self.addEventListener('install', (event) => {
  event.waitUntil(keepAll().then(() => self.skipWaiting()))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const store = await caches.open(STORE)
      const wanted = new Set(Object.keys(FILES).map(keyOf))
      for (const kept of await store.keys()) if (!wanted.has(kept.url)) await store.delete(kept)
      await self.clients.claim()
    })(),
  )
})

// ===== 2. Give them back =====================================================
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return
  const path = fileOf(url)
  if (!FILES[path]) return
  const kept = () => caches.open(STORE).then((store) => store.match(keyOf(path)))
  event.respondWith(
    (async () => {
      // Their names change with what is in them: the kept one is the right one.
      if (path.startsWith('/_next/static/')) return (await kept()) || fetch(event.request)
      const fresh = fetch(event.request)
      let timer
      const slow = new Promise((done) => (timer = setTimeout(done, PATIENCE_MS)))
      try {
        const answer = await Promise.race([fresh, slow])
        if (answer && answer.status < 500) return answer
      } catch {
        // No network: the kept one.
      } finally {
        clearTimeout(timer)
      }
      fresh.catch(() => {})
      return (await kept()) || fresh
    })(),
  )
})
