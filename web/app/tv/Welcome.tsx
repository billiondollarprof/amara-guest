// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/Welcome.tsx: the welcome on a room's TV, once per stay.
 *
 * Three kinds (PLAN.md section 5.3, words in shared/src/greeting.ts):
 *   first visit   "Welcome, Ada"            ribbons and a soft chime
 *   second visit  "Welcome back, Ada"       ribbons and a soft chime
 *   third onward  "Welcome home, Ada"       the Gold List: more ribbons, a
 *                                           higher chime, a gold line
 * It holds for WELCOME_SECONDS. Any button on the remote (any key, or a tap)
 * closes it sooner. Either way onDone runs once.
 *
 * Never: show a phone number, or a title (Mr, Mrs) the front desk did not
 * type. Never stay up forever.
 */
'use client'

import { useEffect, useRef } from 'react'
import { isGold, welcomeKind, welcomeLines, GOLD_LIST_FROM_VISIT } from '@amara/shared'
import { startRibbons } from './ribbons'
import { playChime } from './chime'
import type { Welcome as Due } from './link'
import styles from './welcome.module.css'

// About 3 minutes (PLAN.md). A venue setting for this comes with Details.
export const WELCOME_SECONDS = 180

export function Welcome({
  welcome,
  venue,
  onDone,
}: {
  welcome: Due
  venue: string
  onDone: () => void
}) {
  const kind = welcomeKind(welcome.visit)
  const words = welcomeLines(kind, welcome.name, venue)
  const gold = isGold(welcome.visit)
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
    <section className={`${styles.welcome} ${gold ? styles.gold : ''}`} aria-label="Welcome">
      <div className={styles.photo} aria-hidden="true" />
      <canvas ref={canvas} className={styles.ribbons} aria-hidden="true" />
      <div className={styles.words}>
        <p className={styles.venue}>{venue}</p>
        <h1 className={styles.title}>{words.title}</h1>
        <p className={styles.line}>{words.line}</p>
        {gold && (
          <p className={styles.badge}>
            {welcome.visit === GOLD_LIST_FROM_VISIT
              ? 'You are now on our Gold List'
              : 'Gold List guest'}
          </p>
        )}
      </div>
      <p className={styles.hint}>Press any button to continue</p>
    </section>
  )
}
