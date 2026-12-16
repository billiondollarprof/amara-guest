// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/Welcome.tsx: the Signature Welcome on a room's TV, once per stay.
 *
 * Three kinds (PLAN.md section 5.3, words in shared/src/greeting.ts):
 *   first visit   "Welcome, Ada"            ribbons and a soft chime
 *   second visit  "Welcome back, Ada"       ribbons and a soft chime
 *   third onward  "Welcome home, Ada"       the Gold List: more ribbons, a
 *                                           higher chime, a gold line
 * It holds for WELCOME_SECONDS. Any button on the remote (any key, or a tap)
 * closes it sooner. Either way onDone runs once.
 *
 * Its look is Anthony's TV design (TV-APP.md section 6): the venue at the
 * top, the name in gold italic, the details small along the foot.
 *
 * Never: show a phone number, or a title (Mr, Mrs) the front desk did not
 * type. Never stay up forever.
 */
'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { isGold, welcomeKind, welcomeLines, GOLD_LIST_FROM_VISIT } from '@amara/shared'
import { startRibbons } from './ribbons'
import { playChime } from './chime'
import type { Details, Welcome as Due } from './link'
import { InfoStrip } from './InfoStrip'
import { tvFonts } from './fonts'
import styles from './welcome.module.css'

// About 3 minutes (PLAN.md). A venue setting for this comes with Details.
export const WELCOME_SECONDS = 180

export function Welcome({
  welcome,
  venue,
  details,
  onDone,
}: {
  welcome: Due
  venue: string
  details?: Details
  onDone: () => void
}) {
  const kind = welcomeKind(welcome.visit)
  const words = welcomeLines(kind, welcome.name, venue)
  const gold = isGold(welcome.visit)
  // "Welcome, " in white and the name below it in gold, as in Anthony's
  // design. With no name, the greeting stands alone.
  const name = welcome.name.trim()
  const greeting = name ? words.title.slice(0, words.title.length - name.length) : words.title
  const canvas = useRef<HTMLCanvasElement>(null)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])

  // ===== 1. Ribbons, chime, and closing ======================================
  useEffect(() => {
    let closed = false
    const close = () => {
      if (closed) return
      closed = true
      done.current()
    }
    const stop = canvas.current
      ? startRibbons(canvas.current, gold ? 140 : 90, gold ? 14 : 9)
      : () => {}
    playChime(gold)
    const timer = setTimeout(close, WELCOME_SECONDS * 1000)
    // The first second is ignored, so the press that woke the TV does not
    // close the welcome before the guest has seen it.
    const opened = Date.now()
    const press = () => {
      if (Date.now() - opened > 1000) close()
    }
    window.addEventListener('keydown', press)
    window.addEventListener('pointerdown', press)
    return () => {
      stop()
      clearTimeout(timer)
      window.removeEventListener('keydown', press)
      window.removeEventListener('pointerdown', press)
    }
  }, [gold])

  // ===== 2. The screen =======================================================
  return (
    <section
      className={`${styles.welcome} ${gold ? styles.gold : ''} ${tvFonts}`}
      aria-label="Welcome"
    >
      <div className={styles.photo} aria-hidden="true" />
      <canvas ref={canvas} className={styles.ribbons} aria-hidden="true" />
      <header className={styles.top}>
        <span className={styles.ring} aria-hidden="true">
          {venue.trim().charAt(0).toUpperCase()}
        </span>
        <p className={styles.venue}>{venue}</p>
      </header>
      <div className={styles.words}>
        <h1 className={styles.title}>
          <span className={styles.greet}>{greeting}</span>
          {name && (
            <span className={styles.name} style={{ '--chars': [...name].length } as CSSProperties}>
              {name}
            </span>
          )}
        </h1>
        <p className={styles.line}>{words.line}</p>
        {gold && (
          <p className={styles.badge}>
            {welcome.visit === GOLD_LIST_FROM_VISIT
              ? 'You are now on our Gold List'
              : 'Gold List guest'}
          </p>
        )}
      </div>
      <InfoStrip details={details} />
      <p className={styles.hint}>Press any button to continue</p>
    </section>
  )
}
