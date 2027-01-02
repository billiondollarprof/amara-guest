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
 * the words Keep scrolling at the foot. The idea of the wipe is from that site's
 * "A night at Olympus"; the code is ours.
 *
 * It first followed the finger, pulled the page to a stop at each card and
 * finished a wipe by scrolling by itself. On his phone and his tablet it felt
 * "a little too sticky" (2027-01-02), so now the page only says where it is and
 * the scenes change by themselves.
 *
 * With less motion, no scripts, or a very short screen, the three scenes simply
 * stand one under the other.
 *
 * Never: move the page, or pull it to a stop; show a price, a made up offer, or
 * more than three scenes.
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
import edge from './edge.module.css'
import frame from './frame.module.css'
import styles from './night.module.css'

// The scroll through the night, in hundredths of a screen. Passing one of these
// brings the next thing: the three cards, one by one, and then the morning. Each
// change takes its own time (the styles), so it is never left half done and the
// scroll is always the visitor's own.
const RUN = 300
const TURNS = [70, 125, 180, 235] as const
// Where each of the three cards stands, and where the links in the bar land.
const RESTS = [97, 152, 207] as const
const MARKS = [0, RESTS[0], 275] as const
const between = (at: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (at - from) / (to - from)))

export function Night() {
  const { kind, words, name, guest } = usePlace()
  const morning = words.morning
  const whose = kind === 'hotel' ? guest || GUESTS : 'Last night'
  const whole = useRef<HTMLElement>(null)
  const [gone, setGone] = useState(GONE)
  const stage = useRef<HTMLDivElement>(null)
  const lines = useRef<HTMLDivElement>(null)
  // 0 the bar, 1 to 3 the cards, 4 the morning.
  const [step, setStep] = useState(0)
  const now = step === 0 ? 0 : step < 4 ? 1 : 2
  const front = Math.min(2, Math.max(0, step - 1))
  // A finger on the cards turns them a little before they go.
  const [held, setHeld] = useState<number | null>(null)

  useEffect(() => {
    let live: boolean | null = null
    let across = 0
    let tall = true
    const scenes = whole.current?.querySelectorAll<HTMLElement>('[data-scene]')
    const marks = whole.current?.querySelectorAll<HTMLElement>('[data-mark]')
    return onScroll(() => {
      const box = whole.current
      if (!box) return
      // Decided again only when the phone is turned: its own bar coming and going
      // must not change the layout under a finger.
      if (innerWidth !== across) {
        across = innerWidth
        tall = innerHeight >= 350
      }
      const can = !still() && tall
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
      setStep(TURNS.filter((turn) => at >= turn).length)
      // The first shots go while the scene is still arriving.
      const early = between(-top / innerHeight, -0.35, 0) * 0.16
      setGone(Math.round(Math.min(1, early + between(at, 0, 45) * 0.84) * GONE))
      const ends = [0, TURNS[0], TURNS[3], RUN]
      lines.current?.querySelectorAll('i').forEach((line, i) => {
        line.style.transform = `scaleX(${between(at, ends[i]!, ends[i + 1]!)})`
      })
    })
  }, [])

  // A card is chosen by putting the page where that card stands. Nothing is
  // seen to scroll, because the scene stands still.
  const rest = (card: number) => {
    setHeld(null)
    const box = whole.current
    if (!box?.hasAttribute('data-live')) return
    const run = box.offsetHeight - (stage.current?.offsetHeight ?? innerHeight)
    const top = box.getBoundingClientRect().top + scrollY + (run * RESTS[card]!) / RUN
    scrollTo({ top, behavior: 'instant' })
  }

  const scene = (i: number) => ({ 'data-on': now === i || undefined, 'data-scene': i })
  return (
    <section
      ref={whole}
      className={styles.night}
      data-now={now}
      data-held={held !== null || undefined}
      style={{ '--turn': held ?? front } as CSSProperties}
    >
      <span className={styles.mark} id="inventory" data-mark />
      <span className={styles.mark} id="restaurants" data-mark />
      <span className={styles.mark} id="morning" data-mark />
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
                {words.evening.title[0]} <em>{words.evening.title[1]}</em>
              </h2>
              <p className={frame.lead}>
                {words.evening.lead[0]} <Name /> {words.evening.lead[1]}
              </p>
            </div>
            <Cards
              front={front}
              turnTo={(turn) => setHeld(Math.min(2, Math.max(0, turn)))}
              rest={rest}
            />
          </div>
        </div>

        {/* 3. The morning: the light comes in, and there is one bill. */}
        <div {...scene(2)} className={`${styles.scene} ${styles.day}`}>
          <span
            className={`${styles.photo} ${styles.desk} ${morning.photo === 'opening' ? styles.opening : ''}`}
            data-pic=""
            aria-hidden="true"
          />
          <div className={styles.in}>
            <div className={styles.words}>
              <h2>
                {morning.title[0]} <em>{morning.title[1]}</em>
              </h2>
              <p className={frame.lead}>{morning.lead}</p>
            </div>
            <div className={cards.receipt}>
              <p className={cards.small}>{name}</p>
              <p
                className={cards.who}
                style={{ '--who': Math.max(whose.length, 11) } as CSSProperties}
              >
                {whose}
              </p>
              <ul>
                {morning.list.map((line, i) => (
                  <li key={line} style={{ '--n': i } as CSSProperties}>
                    {line}
                    <svg
                      viewBox="0 0 20 20"
                      width="18"
                      height="18"
                      aria-label={kind === 'hotel' ? 'on the bill' : 'ready'}
                    >
                      <path d="m4 10.5 4 4 8-9" />
                    </svg>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <span className={edge.edge} aria-hidden="true" />

        {/* 4. Where they are, at the top, and that there is more, at the foot. */}
        <div className={styles.where} aria-hidden="true">
          <div ref={lines} className={styles.lines}>
            {words.scenes.map((scene, i) => (
              <span key={i} data-on={now === i || undefined}>
                <i />
                {scene}
              </span>
            ))}
          </div>
          <p className={styles.count}>
            <b key={now}>{now + 1}</b> of {words.scenes.length}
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
