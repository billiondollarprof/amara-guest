// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/page.tsx: what a room's TV shows. Before pairing: a 6 letter code for
 * staff to type on the room. After: the room it belongs to. The welcome
 * and the picture show replace the "ready" screen in BUILD Phase 3.
 *
 * Why: tv.amaraguest.com is opened once on each TV and left there; it must
 * look after itself, with nobody to press anything.
 *
 * Never: show a guest's name before the TV is paired, or ask anyone at the
 * TV to type.
 */
'use client'

import { useEffect, useState } from 'react'
import { ask, nextAskIn, type TvState } from './link'
import styles from './tv.module.css'

export default function TvPage() {
  const [state, setState] = useState<TvState>({ kind: 'starting' })

  // ===== 1. Ask, then ask again on the state's own rhythm ====================
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const run = async () => {
      const next = await ask()
      if (stopped) return
      setState(next)
      timer = setTimeout(() => void run(), nextAskIn(next) * 1000)
    }
    void run()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [])

  // ===== 2. The screen =======================================================
  return (
    <main className={styles.screen}>
      <p className={styles.mark}>Amara Guest</p>
      {state.kind === 'starting' && <p className={styles.quiet}>One moment…</p>}
      {state.kind === 'offline' && (
        <p className={styles.quiet} role="status">
          Connecting to the internet…
        </p>
      )}
      {state.kind === 'code' && (
        <section className={styles.centre} aria-label="Pair this TV">
          <h1 className={styles.title}>Pair this TV</h1>
          <p className={styles.code} aria-label={`Code ${state.code.split('').join(' ')}`}>
            {state.code.split('').map((letter, i) => (
              <span key={i} className={styles.letter}>
                {letter}
              </span>
            ))}
          </p>
          <p className={styles.how}>
            In Amara Guest, open Rooms, choose this room, then Pair a TV and type this code.
          </p>
        </section>
      )}
      {state.kind === 'paired' && (
        <section className={styles.centre} aria-label="This TV is ready">
          <h1 className={styles.title}>{state.roomName ?? `Room ${state.room}`}</h1>
          <p className={styles.how}>{state.venue}. This TV is ready to welcome your guests.</p>
        </section>
      )}
    </main>
  )
}
