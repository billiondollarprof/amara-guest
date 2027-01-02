// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Hero.tsx: two guests walk into their room and the TV knows them. As
 * the visitor scrolls they walk in too, up to that same TV, and put the name
 * of their own hotel on it.
 *
 * Three planes that move apart: the room, the TV fixed to its wall, and the
 * guests in front. The TV is measured where the picture has one, so the live
 * screen sits exactly on it (the shares in SPOT, read off the two pictures).
 *
 * Why: nobody else in the trade lets a hotelier see their own hotel in the
 * product (Mews, Cloudbeds, Canary, Duve, Hoteza and Nonius, looked at
 * 2027-01-02). This is the one thing to remember.
 *
 * Never: hold the scroll. The stage stands still only while the words under it
 * slide up over it.
 */
'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { onScroll, still } from './motion'
import { NAME_LIMIT, usePlace } from './place'
import { Screen } from './Screen'
import frame from './frame.module.css'
import styles from './hero.module.css'

const STAYS = [
  [1, 'First'],
  [2, 'Second'],
  [3, 'Third'],
] as const

const TOLD: Record<number, string> = {
  1: 'They have just checked in. Their name is on the screen before they unpack.',
  2: 'They are back, and the TV says welcome back.',
  3: 'From the third stay they are on your Gold List, and the TV welcomes them home.',
}

const ease = (p: number) => p * p * (3 - 2 * p)

export function Hero() {
  const { typed, setTyped } = usePlace()
  const [visit, setVisit] = useState(1)
  const [party, setParty] = useState(0)
  const whole = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const tv = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let opened = false
    return onScroll(() => {
      const [w, st, sc, t] = [whole.current, stage.current, scene.current, tv.current]
      if (!w || !st || !sc || !t) return
      const wide = innerWidth >= 1000 && innerWidth > innerHeight
      const gone = -w.getBoundingClientRect().top
      if (gone > w.offsetHeight) return
      const raw = Math.min(1, Math.max(0, gone / (innerHeight * 0.62)))
      const p = still() ? (raw > 0.5 ? 1 : 0) : ease(raw)
      // Where the TV is, and where it has to be: across the phone, or on the
      // right of a computer beside the words.
      const x = sc.offsetLeft + t.offsetLeft + t.offsetWidth / 2
      const y = sc.offsetTop + t.offsetTop + t.offsetHeight / 2
      const h = st.offsetHeight
      const width = wide
        ? Math.min(innerWidth * 0.56, h * 1.16)
        : Math.min(innerWidth - 24, (h * 0.38 - 84) / 0.535)
      const toX = wide ? innerWidth * 0.655 : innerWidth / 2
      const toY = wide ? h * 0.52 : 76 + (width / t.offsetWidth) * (t.offsetHeight / 2)
      const scale = 1 + p * (width / t.offsetWidth - 1)
      sc.style.transformOrigin = `${t.offsetLeft + t.offsetWidth / 2}px ${t.offsetTop + t.offsetHeight / 2}px`
      sc.style.transform = `translate(${p * (toX - x)}px, ${p * (toY - y)}px) scale(${scale})`
      st.style.setProperty('--p', p.toFixed(4))
      if (p > 0.96 && !opened) {
        opened = true
        setParty(1)
      }
    })
  }, [])

  return (
    <section ref={whole} className={styles.hero} id="top">
      <div ref={stage} className={styles.stage}>
        <div ref={scene} className={styles.scene}>
          <picture>
            <source
              media="(min-width: 1000px) and (orientation: landscape)"
              srcSet="/img/home/room-wide.webp"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className={styles.room}
              src="/img/home/room-tall.webp"
              alt="A hotel suite at night, its TV lit with the guests' names"
              fetchPriority="high"
            />
          </picture>
          <span className={styles.dim} />
          <div ref={tv} className={styles.tv}>
            <Screen visit={visit} party={party} />
          </div>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={styles.guests} src="/img/home/guests.webp" alt="" />
        <span className={styles.floor} />
        <div className={styles.say}>
          <h1>
            The room knows <em>their name.</em>
          </h1>
          <div className={styles.sell}>
            <p>
              AmaraGuest is the AI powered system that runs your whole hotel or restaurant, and
              welcomes each guest by name on the TV in their room.
            </p>
            <div className={styles.acts}>
              <a className={frame.button} href="#demo">
                Book a private demo
              </a>
              <a className={frame.quiet} href="#welcome">
                Put your hotel on the TV
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className={styles.try} id="welcome">
        <div className={styles.tryIn}>
          <h2>
            Now put <em>your hotel</em> on it.
          </h2>
          <label
            className={styles.field}
            style={{ '--long': Math.max(typed.length, 12) } as CSSProperties}
          >
            <span>The name of your hotel</span>
            <input
              value={typed}
              maxLength={NAME_LIMIT}
              placeholder="Type it here"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="done"
              onChange={(e) => setTyped(e.target.value)}
              onFocus={() => {
                // On a phone the keyboard takes half the screen: the TV goes
                // to the top, so they see the name as they type it.
                const w = whole.current
                if (!w || innerWidth >= 1000) return
                const down = w.getBoundingClientRect().top + scrollY + innerHeight * 0.62
                setTimeout(() => scrollTo({ top: down }), 320)
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.currentTarget.blur()
                setParty((n) => n + 1)
              }}
            />
          </label>
          <div className={styles.stays} role="group" aria-label="Which stay is it?">
            {STAYS.map(([n, words]) => (
              <button
                key={n}
                type="button"
                aria-pressed={visit === n}
                onClick={() => {
                  setVisit(n)
                  setParty((x) => x + 1)
                }}
              >
                {words}
                <span> stay</span>
              </button>
            ))}
          </div>
          <p className={styles.told} aria-live="polite">
            <b>Signature Welcome.</b> {TOLD[visit]}
          </p>
        </div>
      </div>
    </section>
  )
}
