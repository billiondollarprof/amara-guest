// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Screen.tsx: the Signature Welcome, drawn as the TV draws it
 * (tv/Welcome.tsx), at whatever size it is given.
 *
 * The words come from the same place as the real one (shared/greeting.ts), so
 * the page never promises a greeting the TV does not give. The guests are made
 * up, until the visitor checks in and it is their own name.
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

// How long the longest line is once a long name is broken in two.
const half = (words: string, from: number) => {
  if (words.length <= from || !words.includes(' ')) return words.length
  const parts = words.split(' ')
  return Math.min(
    ...parts.map((_, i) =>
      Math.max(parts.slice(0, i).join(' ').length, parts.slice(i).join(' ').length),
    ),
  )
}

export function Screen({ visit, party }: { visit: number; party: number }) {
  const { name, guest } = usePlace()
  const who = guest || GUESTS
  const words = welcomeLines(welcomeKind(visit), who, name)
  const long = half(name, 28)
  const whoLong = half(who, 20)
  const greeting = words.title.slice(0, words.title.length - who.length)
  const canvas = useRef<HTMLCanvasElement>(null)
  // Ribbons fall when the welcome changes, as they do in the room.
  useEffect(() => {
    if (!party || !canvas.current) return
    return startRibbons(canvas.current, visit > 2 ? 60 : 34, 3)
  }, [party, visit])
  return (
    <div
      className={styles.screen}
      data-first={!party || undefined}
      data-loyal={visit > 2 || undefined}
      data-tall={long < name.length || undefined}
    >
      <span className={styles.light} />
      <canvas ref={canvas} className={styles.ribbons} aria-hidden="true" />
      <span className={styles.venue} style={{ '--long': Math.max(long, 16) } as CSSProperties}>
        {name}
      </span>
      <span className={styles.words} key={`${visit} ${who}`}>
        <span className={styles.hello}>{greeting}</span>
        <span
          className={styles.guest}
          style={{ '--who': Math.max(whoLong, 9, whoLong < who.length ? 15 : 0) } as CSSProperties}
        >
          {who}
        </span>
        <span className={styles.line}>{words.line}</span>
        {visit > 2 && <span className={styles.list}>You are now on our Gold List</span>}
      </span>
    </div>
  )
}
