// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * sign-in/SignInPhotos.tsx: the hotel pictures behind the sign in card and
 * the unlock screen, moving slowly and taking turns.
 *
 * Why: Anthony, 2026-12-15: "image displaying animated slowly ... moving
 * out and zooming in and another image coming out", as Rhema's sign in does
 * (Rhema web/components/auth/SignInPhotos.tsx, studied and matched, rule
 * 3A). And "the image is not on full screen": on his iPhone white showed
 * at the top and bottom, so this layer is fixed to the whole screen and the
 * page behind it is emerald, never ivory (sign-in-photos.module.css).
 *
 * How it works:
 *   1. Five pictures take turns, 8 seconds each. The one on show zooms and
 *      drifts slowly the whole time, then fades slowly into the next.
 *   2. Better than Rhema in two ways: the next picture is fully loaded
 *      before the fade starts, so the screen never fades into nothing on a
 *      slow line; and the turns pause while the tab is hidden, so a phone
 *      left on the sign in screen does not spend battery.
 *   3. Only the first picture, and the one after it, load at the start.
 *   4. Somebody whose device asks for less motion sees the first picture,
 *      still.
 *
 * Never: put anything a person must read on the pictures. They are
 * decoration, so a screen reader skips them, and the emerald veil keeps the
 * white card easy to read.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import styles from './sign-in-photos.module.css'

// ===== 1. The pictures and the timing =====
const PHOTOS: string[] = ['reception', 'arrival', 'dining', 'front-desk', 'lamp']
// 8 seconds each; the fade between two pictures takes 2.5 of those (CSS).
const SHOW_EACH_MS = 8000
// Each picture moves its own way, so no two turns look the same.
const MOVES = [styles.driftRight, styles.driftLeft, styles.rise, styles.driftLeft, styles.settle]

// ===== 2. Load a picture before it is shown =====
function loadPicture(name: string): Promise<void> {
  return new Promise((resolve) => {
    const picture = new Image()
    picture.onload = () => resolve()
    // A picture that fails still takes its turn: the veil covers the gap.
    picture.onerror = () => resolve()
    picture.src = `/img/${name}.webp`
  })
}

// ===== 3. The slideshow =====
export function SignInPhotos() {
  // current: the picture on show. previous: the one fading out behind it.
  // furthest: how far the slideshow has got, so pictures load one ahead.
  const [slides, setSlides] = useState({ current: 0, previous: -1, furthest: 0 })
  // The picture on show, kept outside the drawing so the timer can read it.
  const showing = useRef(0)

  useEffect(() => {
    // Less motion asked for: stay on the first picture.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let stopped = false
    let timer: ReturnType<typeof setTimeout> | undefined

    // Wait the turn, make sure the next picture is loaded, then move on.
    const nextTurn = () => {
      clearTimeout(timer)
      timer = setTimeout(async () => {
        const upcoming = (showing.current + 1) % PHOTOS.length
        await loadPicture(PHOTOS[upcoming] ?? PHOTOS[0]!)
        if (stopped || document.hidden) return
        const leaving = showing.current
        showing.current = upcoming
        setSlides((now) => ({
          current: upcoming,
          previous: leaving,
          furthest: Math.max(now.furthest, upcoming),
        }))
        nextTurn()
      }, SHOW_EACH_MS)
    }

    // Tab hidden: stop. Tab back: start the turn again from the full wait.
    const onVisibility = () => {
      clearTimeout(timer)
      if (!document.hidden) nextTurn()
    }

    nextTurn()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stopped = true
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return (
    <div className={styles.photos} aria-hidden="true" data-photo={PHOTOS[slides.current]}>
      {PHOTOS.map((name, index) => {
        // Not reached yet, and not the next one: leave it unloaded for now.
        if (index > slides.furthest + 1) return null
        const state =
          index === slides.current
            ? styles.showing
            : index === slides.previous
              ? styles.leaving
              : ''
        return (
          // A plain img on purpose: the site is exported as static files,
          // so Next's image service is not there to resize anything.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={name}
            className={`${styles.photo} ${MOVES[index]} ${state}`}
            src={`/img/${name}.webp`}
            alt=""
            decoding="async"
            fetchPriority={index === 0 ? 'high' : 'low'}
          />
        )
      })}
      <div className={styles.veil} />
    </div>
  )
}
