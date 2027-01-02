// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/motion.ts: everything on the landing page that moves with the scroll.
 *
 * Two things only:
 *   useScene   tells a section how far it has travelled, 0 to 1, on each frame
 *              it is near the screen
 *   useReveals lets anything marked data-r arrive once, when it is reached
 *
 * Why: the ideas are Scrollcraft's (github.com/nateherkai/scroll-craft, MIT,
 * 0.3.1, read 2027-01-02); the code is ours and small, because the whole page
 * needs these two.
 *
 * Never: take the scroll away from the finger, or hide words from somebody
 * with no scripts or with reduced motion on.
 */
'use client'

import { useEffect, useRef, type RefObject } from 'react'

// The first screen has two pictures: tall for a phone, wide for a computer and
// for a phone on its side. The same words are in hero.module.css.
export const WIDE =
  '(min-width: 1000px) and (orientation: landscape), (orientation: landscape) and (max-height: 540px)'
export const wide = () => matchMedia(WIDE).matches
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

// 1. One listener for the page; every scene is asked once a frame.
const scenes = new Set<() => void>()
let waiting = false
function ask() {
  if (waiting) return
  waiting = true
  requestAnimationFrame(() => {
    waiting = false
    scenes.forEach((scene) => scene())
  })
}
export function onScroll(scene: () => void): () => void {
  if (!scenes.size) {
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
  }
  scenes.add(scene)
  scene()
  return () => {
    scenes.delete(scene)
    if (scenes.size) return
    removeEventListener('scroll', ask)
    removeEventListener('resize', ask)
  }
}

// 2. How far a section has come: 0 as its top enters at the foot of the
//    screen, 1 as its top reaches the line given (a share of the screen's
//    height from the top). Written on it as --p for the styles.
export function useScene<T extends HTMLElement>(
  until = 0.2,
  each?: (p: number) => void,
): RefObject<T | null> {
  const ref = useRef<T>(null)
  const call = useRef(each)
  useEffect(() => {
    call.current = each
  }, [each])
  useEffect(() => {
    let last = -1
    return onScroll(() => {
      const box = ref.current?.getBoundingClientRect()
      if (!box) return
      const run = innerHeight * (1 - until)
      const p = still() ? 1 : Math.min(1, Math.max(0, (innerHeight - box.top) / run))
      if (p === last) return
      last = p
      ref.current?.style.setProperty('--p', p.toFixed(4))
      call.current?.(p)
    })
  }, [until])
  return ref
}

// 3. Arrivals. Until the page wakes up everything is simply there.
export function useReveals(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const page = root.current
    if (!page) return
    // 3. The pictures further down come after the first screen is whole, so
    // they never keep it waiting (data-pic in frame.module.css).
    const draw = () => page.setAttribute('data-drawn', '')
    const drawn = window.setTimeout(draw, 2500)
    addEventListener('scroll', draw, { once: true, passive: true })
    return () => {
      clearTimeout(drawn)
      removeEventListener('scroll', draw)
    }
  }, [root])
  useEffect(() => {
    const page = root.current
    if (!page || still()) return
    const seen = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.setAttribute('data-in', '')
          seen.unobserve(entry.target)
        }),
      // All above the screen counts as reached, so a fast thumb leaves nothing
      // hidden behind it.
      { rootMargin: '100000px 0px -12% 0px', threshold: 0.05 },
    )
    page.querySelectorAll('[data-r]').forEach((el) => {
      // Already on the screen, or passed: never hidden first.
      if (el.getBoundingClientRect().top < innerHeight) el.setAttribute('data-in', '')
      else seen.observe(el)
    })
    page.setAttribute('data-awake', '')
    return () => seen.disconnect()
  }, [root])
}
