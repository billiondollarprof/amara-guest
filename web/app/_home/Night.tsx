// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Night.tsx: one night in the house, in three scenes: the bar, the
 * restaurant, and the front desk in the morning. The page stands still while
 * each scene is wiped over the last from the foot of the screen.
 *
 * Why: Anthony, 2027-01-02, about his Olympus site: "you scroll one, it
 * reveals something ... maybe just 2 or 3 ... you actually know that it is
 * scrolling". So there is a count, a line that fills for each scene, and the
 * words Keep scrolling. The idea and the numbers of the wipe are from that
 * site's "A night at Olympus"; the code is ours.
 *
 * With less motion, no scripts, or a phone on its side, the three scenes simply
 * stand one under the other.
 *
 * Never: show a price, a made up offer, or more than three scenes.
 */
'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { LogoMark } from '@/lib/brand/Logo'
import { Bottle, GONE } from './Bottle'
import { onScroll, still } from './motion'
import { usePlace } from './place'
import { GUESTS } from './Screen'
import cards from './cards.module.css'
import frame from './frame.module.css'
import styles from './night.module.css'

const SCENES = ['The bar', 'The restaurant', 'The morning'] as const
// Where each part starts and ends, as a share of the whole scroll.
const WIPES = [
  [0.28, 0.39],
  [0.7, 0.81],
] as const
const HOLDS = [
  [0, 0.28],
  [0.39, 0.7],
  [0.81, 1],
] as const
const TONIGHT = ['Grilled sea bass', 'Jollof rice', 'Ribeye steak', 'Warm chocolate cake'] as const
const DRINKS = [
  'Red wine by the glass',
  'Chapman',
  'Whisky by the shot',
  'Fresh orange juice',
] as const
const OPINION = ['The food', 'The service', 'The atmosphere', 'Only the team reads it'] as const
const BILL = [
  'Deluxe room, 3 nights',
  'Grilled sea bass',
  'Jollof rice',
  'Whisky, 2 shots',
] as const

const between = (p: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (p - from) / (to - from)))

export function Night() {
  const { typed, name, guest } = usePlace()
  const whole = useRef<HTMLElement>(null)
  const [gone, setGone] = useState(GONE)
  const [now, setNow] = useState(0)

  useEffect(() => {
    let live: boolean | null = null
    const scenes = whole.current?.querySelectorAll<HTMLElement>('[data-scene]')
    const marks = whole.current?.querySelectorAll<HTMLElement>('[data-mark]')
    return onScroll(() => {
      const box = whole.current
      if (!box) return
      const can = !still() && innerHeight >= 350
      if (can !== live) {
        live = can
        box.toggleAttribute('data-live', can)
        if (!can) setGone(GONE)
      }
      // Where the links in the bar land: on each scene, wherever it stands.
      const run = box.offsetHeight - innerHeight
      marks?.forEach((mark, i) => {
        const at = can ? run * (i ? HOLDS[i]![0] + 0.04 : 0) : (scenes?.[i]?.offsetTop ?? 0)
        mark.style.top = `${at}px`
      })
      if (!can) return
      const top = box.getBoundingClientRect().top
      if (top > innerHeight || top < -box.offsetHeight) return
      const p = Math.min(1, Math.max(0, -top / run))
      const one = between(p, ...WIPES[0])
      const two = between(p, ...WIPES[1])
      box.style.setProperty('--one', one.toFixed(4))
      box.style.setProperty('--two', two.toFixed(4))
      // The cards turn: each one rests at the front, then makes way.
      const turn = between(p, 0.47, 0.53) + between(p, 0.59, 0.65)
      box.style.setProperty('--fan', between(p, 0.35, 0.43).toFixed(4))
      box.style.setProperty('--turn', turn.toFixed(4))
      box.style.setProperty('--bill', between(p, 0.78, 0.94).toFixed(4))
      HOLDS.forEach(([from, to], i) =>
        box.style.setProperty(`--bar${i}`, between(p, from, to).toFixed(4)),
      )
      // The first shots go while the scene is still arriving.
      const early = between(-top / innerHeight, -0.35, 0) * 0.16
      setGone(Math.round(Math.min(1, early + between(p, 0, 0.24) * 0.84) * GONE))
      setNow(two > 0.55 ? 2 : one > 0.55 ? 1 : 0)
      box.toggleAttribute('data-day', two > 0.12)
    })
  }, [])

  const scene = (i: number) => ({ 'data-on': now === i || undefined, 'data-scene': i })
  return (
    <section ref={whole} className={styles.night}>
      <span className={styles.mark} id="inventory" data-mark />
      <span className={styles.mark} id="restaurants" data-mark />
      <span className={styles.mark} id="morning" data-mark />
      <div className={styles.stage}>
        {/* 1. The bar. */}
        <div {...scene(0)} className={styles.scene}>
          <span className={`${styles.photo} ${styles.bar}`} aria-hidden="true" />
          <div className={`${styles.in} ${styles.shelf}`}>
            <div className={styles.words}>
              <h2>
                Know where <em>every shot</em> went.
              </h2>
              <p className={frame.lead}>
                You buy by the bottle and sell by the shot. Count the bar at closing, and AmaraGuest
                Inventory shows you the gap.
              </p>
            </div>
            <Bottle gone={gone} />
          </div>
        </div>

        {/* 2. The restaurant: three cards, each coming to the front in turn. */}
        <div {...scene(1)} className={styles.scene}>
          <span className={`${styles.photo} ${styles.dinner}`} aria-hidden="true" />
          <div className={styles.in}>
            <div className={styles.words}>
              <h2>
                A restaurant <em>without rooms?</em>
              </h2>
              <p className={frame.lead}>
                AmaraGuest works there too. Your dishes show on your own screens, and guests tell
                you privately how it was.
              </p>
            </div>
            <div className={cards.fan}>
              <div className={cards.card}>
                <i className={cards.back} aria-hidden="true">
                  <LogoMark size={64} />
                </i>
                <div>
                  <p className={cards.small}>{typed.trim() ? name : 'Your Restaurant'}</p>
                  <p className={cards.title}>On the menu tonight</p>
                  <ul>
                    {TONIGHT.map((dish) => (
                      <li key={dish}>{dish}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className={cards.card}>
                <i className={cards.back} aria-hidden="true">
                  <LogoMark size={64} />
                </i>
                <div>
                  <p className={cards.small}>{typed.trim() ? name : 'Your Restaurant'}</p>
                  <p className={cards.title}>From the bar</p>
                  <ul>
                    {DRINKS.map((drink) => (
                      <li key={drink}>{drink}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className={cards.card}>
                <i className={cards.back} aria-hidden="true">
                  <LogoMark size={64} />
                </i>
                <div>
                  <p className={cards.small}>Private Opinions</p>
                  <p className={cards.title}>How was your dinner?</p>
                  <ul>
                    {OPINION.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 3. The morning: the light comes in, and there is one bill. */}
        <div {...scene(2)} className={`${styles.scene} ${styles.day}`}>
          <span className={`${styles.photo} ${styles.desk}`} aria-hidden="true" />
          <div className={styles.in}>
            <div className={styles.words}>
              <h2>
                In the morning, <em>one bill.</em>
              </h2>
              <p className={frame.lead}>
                The room, last night&apos;s dinner and the whisky are on it already. Your guest
                checks out with one itemised receipt.
              </p>
            </div>
            <div className={cards.receipt}>
              <p className={cards.small}>{name}</p>
              <p
                className={cards.who}
                style={{ '--who': Math.max((guest || GUESTS).length, 11) } as CSSProperties}
              >
                {guest || GUESTS}
              </p>
              <ul>
                {BILL.map((line, i) => (
                  <li key={line} style={{ '--n': i } as CSSProperties}>
                    {line}
                    <svg viewBox="0 0 20 20" width="18" height="18" aria-label="on the bill">
                      <path d="m4 10.5 4 4 8-9" />
                    </svg>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <span className={styles.edge} aria-hidden="true" />

        {/* 4. Where they are, and that there is more. */}
        <div className={styles.where} aria-hidden="true">
          <p className={styles.count}>
            <b key={now}>{now + 1}</b> of {SCENES.length}
          </p>
          <div className={styles.lines}>
            {SCENES.map((words, i) => (
              <span key={words} data-on={now === i || undefined}>
                <i style={{ transform: `scaleX(var(--bar${i}, 0))` }} />
                {words}
              </span>
            ))}
          </div>
          <p className={styles.more} data-done={now === 2 || undefined}>
            <i />
            Keep scrolling
          </p>
        </div>
      </div>
    </section>
  )
}
