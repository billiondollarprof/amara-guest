// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Night.tsx: one night in the house, in three scenes: the bar, the
 * restaurant, and the front desk in the morning. The page stands still while
 * each scene is wiped over the last from the foot of the screen.
 *
 * Why: Anthony, 2027-01-02, about his Olympus site: "you scroll one, it
 * reveals something ... maybe just 2 or 3 ... you actually know that it is
 * scrolling", and the signals "not just at the bottom, but somewhere at the
 * top". So there is a count and a line that fills for each scene at the top, and
 * the words Keep scrolling at the foot. Every stop is long enough to read, and
 * a phone rests on each one (the stops in night.module.css). The idea and the numbers
 * of the wipe are from that site's "A night at Olympus"; the code is ours.
 *
 * With less motion, no scripts, or a phone on its side, the three scenes simply
 * stand one under the other.
 *
 * Never: show a price, a made up offer, or more than three scenes.
 */
'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Bottle, GONE } from './Bottle'
import { Cards } from './Cards'
import { onScroll, still } from './motion'
import { usePlace } from './place'
import { GUESTS } from './Screen'
import { Name } from './Name'
import cards from './cards.module.css'
import frame from './frame.module.css'
import styles from './night.module.css'

const SCENES = ['Bar', 'Restaurant', 'Morning'] as const
// The scroll through the night, in hundredths of a screen. A wipe, or the turn
// of a card, runs from the first number to the second.
const RUN = 440
const WIPES = [
  [80, 125],
  [335, 380],
] as const
const TURNS = [
  [185, 215],
  [260, 290],
] as const
// Where each of the three cards is still, and where a phone rests on it.
const RESTS = [152, 237, 312] as const
const HOLDS = [
  [0, 80],
  [125, 335],
  [380, RUN],
] as const
// Where the links in the bar land, and where a phone rests. The first rest has
// the bottle already counted.
const MARKS = [0, RESTS[0], RUN] as const
const STOPS = [60, ...RESTS, RUN] as const
const BILL = [
  'Deluxe room, 3 nights',
  'Grilled sea bass',
  'Jollof rice',
  'Whisky, 2 shots',
] as const

const between = (at: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (at - from) / (to - from)))

// The scroll at which the cards stand like this: 0 to 2, and between.
function whereTurned(turn: number): number {
  const t = Math.min(2, Math.max(0, turn))
  if (Number.isInteger(t)) return RESTS[t]!
  const [from, to] = TURNS[Math.floor(t)]!
  return from + (to - from) * (t % 1)
}

export function Night() {
  const { name, guest } = usePlace()
  const whole = useRef<HTMLElement>(null)
  const [gone, setGone] = useState(GONE)
  const stage = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(0)
  const [front, setFront] = useState(0)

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
      const run = box.offsetHeight - (stage.current?.offsetHeight ?? innerHeight)
      marks?.forEach((mark, i) => {
        const top = can ? (run * MARKS[i]!) / RUN : (scenes?.[i]?.offsetTop ?? 0)
        mark.style.top = `${top}px`
      })
      if (!can) return
      const top = box.getBoundingClientRect().top
      if (top > innerHeight || top < -box.offsetHeight) return
      const at = Math.min(1, Math.max(0, -top / run)) * RUN
      const write = (name: string, share: number) => box.style.setProperty(name, share.toFixed(4))
      const one = between(at, ...WIPES[0])
      const two = between(at, ...WIPES[1])
      write('--one', one)
      write('--two', two)
      // The cards turn: each one rests at the front, then makes way.
      const turn = between(at, ...TURNS[0]) + between(at, ...TURNS[1])
      write('--fan', between(at, 108, 138))
      write('--turn', turn)
      write('--bill', between(at, 358, 400))
      HOLDS.forEach(([from, to], i) => write(`--bar${i}`, between(at, from, to)))
      // The first shots go while the scene is still arriving.
      const early = between(-top / innerHeight, -0.35, 0) * 0.16
      setGone(Math.round(Math.min(1, early + between(at, 0, 55) * 0.84) * GONE))
      setNow(two > 0.55 ? 2 : one > 0.55 ? 1 : 0)
      setFront(Math.round(turn))
      // The wipe comes up from the foot: the words down there change first.
      box.toggleAttribute('data-low', at > 318)
      box.toggleAttribute('data-day', two > 0.86)
    })
  }, [])

  // The cards are turned by moving the page. While a finger does it, the page
  // does not pull to its own stops.
  const free = useRef(0)
  const roll = (at: number, behavior: ScrollBehavior) => {
    const box = whole.current
    if (!box?.hasAttribute('data-live')) return
    const all = document.documentElement
    all.style.scrollSnapType = 'none'
    clearTimeout(free.current)
    free.current = window.setTimeout(() => (all.style.scrollSnapType = ''), 1100)
    const run = box.offsetHeight - (stage.current?.offsetHeight ?? innerHeight)
    const top = box.getBoundingClientRect().top + scrollY + (run * at) / RUN
    scrollTo({ top, behavior })
  }

  // A finger that lets go in the middle of a wipe, or of a card's turn, would
  // leave two things half and half. The page finishes it, the way it was going.
  useEffect(() => {
    if (!matchMedia('(pointer: coarse)').matches) return
    let wait = 0
    let finger = false
    let last = scrollY
    let way = 1
    const finish = () => {
      const box = whole.current
      if (finger || !box?.hasAttribute('data-live')) return
      const run = box.offsetHeight - (stage.current?.offsetHeight ?? innerHeight)
      const at = (-box.getBoundingClientRect().top / run) * RUN
      // Between each stop and the next there is one wipe or one turn.
      const moves = [WIPES[0], ...TURNS, WIPES[1]]
      const i = moves.findIndex(([from, to]) => at > from && at < to)
      if (i >= 0) roll(STOPS[way > 0 ? i + 1 : i]!, 'smooth')
    }
    const later = () => {
      clearTimeout(wait)
      wait = window.setTimeout(finish, 180)
    }
    const moved = () => {
      if (scrollY !== last) way = scrollY - last
      last = scrollY
      later()
    }
    const touch = (e: TouchEvent) => {
      finger = e.touches.length > 0
      later()
    }
    const on = { passive: true }
    addEventListener('scroll', moved, on)
    addEventListener('touchstart', touch, on)
    addEventListener('touchend', touch, on)
    addEventListener('touchcancel', touch, on)
    return () => {
      clearTimeout(wait)
      removeEventListener('scroll', moved)
      removeEventListener('touchstart', touch)
      removeEventListener('touchend', touch)
      removeEventListener('touchcancel', touch)
    }
  }, [])

  const scene = (i: number) => ({ 'data-on': now === i || undefined, 'data-scene': i })
  return (
    <section ref={whole} className={styles.night}>
      <span className={styles.mark} id="inventory" data-mark />
      <span className={styles.mark} id="restaurants" data-mark />
      <span className={styles.mark} id="morning" data-mark />
      {STOPS.map((at) => (
        <span key={at} className={styles.stop} style={{ top: `${at}svh` }} />
      ))}
      <div ref={stage} className={styles.stage}>
        {/* 1. The bar. */}
        <div {...scene(0)} className={styles.scene}>
          <span className={`${styles.photo} ${styles.bar}`} data-pic="" aria-hidden="true" />
          <div className={`${styles.in} ${styles.shelf}`}>
            <div className={styles.words}>
              <h2>
                Know where <em>every shot</em> went.
              </h2>
              <p className={frame.lead}>
                You buy by the bottle and sell by the shot. Count the bar at closing, and <Name />{' '}
                Inventory shows you the gap.
              </p>
            </div>
            <Bottle gone={gone} />
          </div>
        </div>

        {/* 2. The restaurant: three cards, each coming to the front in turn. */}
        <div {...scene(1)} className={styles.scene}>
          <span className={`${styles.photo} ${styles.dinner}`} data-pic="" aria-hidden="true" />
          <div className={styles.in}>
            <div className={styles.words}>
              <h2>
                A restaurant <em>without rooms?</em>
              </h2>
              <p className={frame.lead}>
                <Name /> works there too. Your dishes show on your own screens, and guests tell you
                privately how it was.
              </p>
            </div>
            <Cards
              front={front}
              turnTo={(turn) => roll(whereTurned(turn), 'instant')}
              rest={(card) => roll(RESTS[card]!, 'smooth')}
            />
          </div>
        </div>

        {/* 3. The morning: the light comes in, and there is one bill. */}
        <div {...scene(2)} className={`${styles.scene} ${styles.day}`}>
          <span className={`${styles.photo} ${styles.desk}`} data-pic="" aria-hidden="true" />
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

        {/* 4. Where they are, at the top, and that there is more, at the foot. */}
        <div className={styles.where} aria-hidden="true">
          <div className={styles.lines}>
            {SCENES.map((words, i) => (
              <span key={words} data-on={now === i || undefined}>
                <i style={{ transform: `scaleX(var(--bar${i}, 0))` }} />
                {words}
              </span>
            ))}
          </div>
          <p className={styles.count}>
            <b key={now}>{now + 1}</b> of {SCENES.length}
          </p>
        </div>
        <p className={styles.more} data-cards={now === 1 || undefined} aria-hidden="true">
          <i />
          Keep scrolling
        </p>
      </div>
    </section>
  )
}
