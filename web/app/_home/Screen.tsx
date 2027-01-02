// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Screen.tsx: the Signature Welcome, drawn as the TV draws it
 * (tv/Welcome.tsx), at whatever size it is given.
 *
 * The words come from the same place as the real one (shared/greeting.ts), so
 * the page never promises a greeting the TV does not give. The guests are made
 * up.
 *
 * Never: show a phone, a room's bill, or a real guest.
 */
'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { welcomeKind, welcomeLines } from '@amara/shared'
import { startRibbons } from '../tv/ribbons'
import { usePlace } from './place'
import styles from './screen.module.css'

export const GUESTS = 'Ada & James'

export function Screen({ visit, party }: { visit: number; party: number }) {
  const { name } = usePlace()
  const words = welcomeLines(welcomeKind(visit), GUESTS, name)
  const greeting = words.title.slice(0, words.title.length - GUESTS.length)
  const canvas = useRef<HTMLCanvasElement>(null)
  // Ribbons fall when the welcome changes, as they do in the room.
  useEffect(() => {
    if (!party || !canvas.current) return
    return startRibbons(canvas.current, visit > 2 ? 60 : 34, 3)
  }, [party, visit])
  return (
    <div className={styles.screen} data-loyal={visit > 2 || undefined}>
      <span className={styles.light} />
      <canvas ref={canvas} className={styles.ribbons} aria-hidden="true" />
      <span
        className={styles.venue}
        style={{ '--long': Math.max(name.length, 16) } as CSSProperties}
      >
        {name}
      </span>
      <span className={styles.words} key={visit}>
        <span className={styles.hello}>{greeting}</span>
        <span className={styles.guest}>{GUESTS}</span>
        <span className={styles.line} style={{ '--said': words.line.length } as CSSProperties}>
          {words.line}
        </span>
        {visit > 2 && <span className={styles.list}>You are now on our Gold List</span>}
      </span>
    </div>
  )
}
