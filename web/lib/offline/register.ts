// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/offline/register.ts: asks the browser to keep the staff app on this
 * device (web/offline-sw.js), once the first screen is up.
 *
 * Never: run while the first screen is loading, or in a build on somebody's
 * own computer, where an old copy would hide their changes.
 */
export function keepAppHere() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return
  const start = () => void navigator.serviceWorker.register('/sw.js').catch(() => {})
  if (document.readyState === 'complete') setTimeout(start, 2000)
  else window.addEventListener('load', () => setTimeout(start, 2000), { once: true })
}
