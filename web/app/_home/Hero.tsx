// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Hero.tsx: the visitor arrives. A welcome is typed on the doors of a
 * suite (Typed.tsx), they open, the lights
 * come up, two guests see their name on the TV and smile. Then the visitor can
 * check in and see their own. The button See their next stay walks them up to
 * that TV, where they change the stay (Try.tsx). Nobody else is shown that:
 * the next scroll is the next part of the page (Anthony, 2027-01-02).
 *
 * Planes that move apart: the room, the TV fixed to its wall, the guests in
 * front, the doors nearest. The TV is measured where the picture has one, so
 * the live screen sits exactly on it (the shares in hero.module.css).
 *
 * Why: "before you're promising something, at least let there be a tip of an
 * iceberg" (Anthony, 2027-01-02). The page gives the experience it sells.
 *
 * Never: hold the scroll, show the stays to somebody who did not ask, make a sound nobody asked for, or hide the words from
 * somebody with no scripts: the doors open by themselves in the styles.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import { Air, City } from './Air'
import { Board } from './Board'
import { CheckIn } from './CheckIn'
import { Guests } from './Guests'
import { still, wide, WIDE } from './motion'
import { usePlace } from './place'
import { Name } from './Name'
import { Screen } from './Screen'
import { Try } from './Try'
import { Typed } from './Typed'
import type { Kind } from './words'
import air from './air.module.css'
import doorway from './doors.module.css'
import frame from './frame.module.css'
import styles from './hero.module.css'

// From the press: shut by 560, the card beeps, the latch, then they swing.
const SHUT = 560
const SWING = 3300

export function Hero() {
  const { kind, words, pick, typed, guest, setGuest } = usePlace()
  const [visit, setVisit] = useState(1)
  const [party, setParty] = useState(0)
  const [take, setTake] = useState(0)
  const [near, setNear] = useState(false)
  const stage = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const tv = useRef<HTMLDivElement>(null)
  const say = useRef<HTMLDivElement>(null)
  const doors = useRef<HTMLDivElement>(null)
  const card = useRef<HTMLDialogElement>(null)

  // 1. The walk up to the TV, when its button is pressed. It takes its own time
  // and no scroll. Once the first screen has gone by, it is as it was.
  useEffect(() => {
    const [st, sc, t] = [stage.current, scene.current, tv.current]
    const far = sc?.parentElement
    if (!near || !st || !sc || !t || !far) return
    const walk = () => {
      const beside = wide()
      // Where the TV is, and where it has to be: across the phone, or on the
      // right of a computer beside the words.
      const x = far.offsetLeft + sc.offsetLeft + t.offsetLeft + t.offsetWidth / 2
      const y = sc.offsetTop + t.offsetTop + t.offsetHeight / 2
      // The part of the phone always in sight, whatever its own bar is doing.
      const h = say.current?.offsetHeight ?? st.offsetHeight
      // A tablet held upright has the room for a larger TV (try.module.css).
      const share = innerWidth >= 700 ? 0.46 : 0.38
      const head = h > 700 ? 92 : 76
      const width = beside
        ? Math.min(innerWidth * 0.56, h * 1.16)
        : Math.min(innerWidth - 24, (h * share - head - 8) / 0.535)
      const toX = beside ? innerWidth * 0.655 : innerWidth / 2
      const toY = beside ? h * 0.52 : head + (width / t.offsetWidth) * (t.offsetHeight / 2)
      sc.style.transformOrigin = `${t.offsetLeft + t.offsetWidth / 2}px ${t.offsetTop + t.offsetHeight / 2}px`
      sc.style.transform = `translate(${toX - x}px, ${toY - y}px) scale(${width / t.offsetWidth})`
    }
    walk()
    addEventListener('resize', walk)
    const there = setTimeout(() => setParty((n) => n + 1), 1000)
    const gone = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) return
      setNear(false)
      setVisit(1)
    })
    gone.observe(st)
    return () => {
      removeEventListener('resize', walk)
      clearTimeout(there)
      gone.disconnect()
      sc.style.transform = ''
    }
  }, [near])

  // 2. They check in: the doors close, the name is put on, the doors open.
  const arrive = (name: string, run: Kind) => {
    scrollTo({ top: 0, behavior: 'instant' })
    setVisit(1)
    setNear(false)
    if (still()) {
      setGuest(name)
      pick(run)
      return
    }
    const time = { duration: SWING, fill: 'both' as const }
    const shut = SHUT / SWING
    for (const [leaf, way] of [
      [doors.current?.children[0], 1],
      [doors.current?.children[1], -1],
    ] as const)
      leaf?.animate(
        [
          { transform: `rotateY(${way * 88}deg)`, opacity: 1, easing: 'cubic-bezier(.5,0,.3,1)' },
          { transform: 'rotateY(0deg)', opacity: 1, offset: shut },
          {
            transform: 'rotateY(0deg)',
            opacity: 1,
            offset: shut + 0.13,
            easing: 'cubic-bezier(.45,0,.15,1)',
          },
          { transform: `rotateY(${way * 88}deg)`, opacity: 1, offset: 0.97 },
          { transform: `rotateY(${way * 90}deg)`, opacity: 0 },
        ],
        time,
      )
    world.current?.animate(
      [
        { transform: 'none', filter: 'brightness(1)' },
        { transform: 'scale(1.16)', filter: 'brightness(.25)', offset: shut },
        {
          transform: 'scale(1.16)',
          filter: 'brightness(.25)',
          offset: shut + 0.2,
          easing: 'cubic-bezier(.2,.6,.2,1)',
        },
        { transform: 'none', filter: 'brightness(1)' },
      ],
      { ...time, fill: 'none' },
    )
    setTimeout(() => {
      setGuest(name)
      pick(run)
      setTake((n) => n + 1)
    }, SHUT + 60)
    setTimeout(() => setParty((n) => n + 1), SHUT + 1500)
  }

  // 3. On a computer the planes answer the pointer, a few pixels each.
  const lean = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    stage.current?.style.setProperty('--mx', (e.clientX / innerWidth - 0.5).toFixed(3))
    stage.current?.style.setProperty('--my', (e.clientY / innerHeight - 0.5).toFixed(3))
  }

  // Checked in, the hotel's TV has their own name on it.
  const gold = kind === 'hotel' && guest ? 'your name.' : words.title[1]
  return (
    <section className={styles.hero} id="top">
      <div ref={stage} className={styles.stage} data-near={near || undefined} onPointerMove={lean}>
        <div ref={world} className={styles.world}>
          <div className={styles.far}>
            <div ref={scene} className={styles.scene}>
              <picture>
                <source media={WIDE} srcSet={`/img/home/${words.room}-wide.webp`} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className={styles.room}
                  src={`/img/home/${words.room}-tall.webp`}
                  alt={words.roomSays}
                  fetchPriority="high"
                />
              </picture>
              <span className={air.lamp} />
              <City />
              <span className={styles.dim} />
              <span className={air.halo} />
              <div ref={tv} className={styles.tv}>
                {kind === 'hotel' ? (
                  <Screen visit={visit} party={party} />
                ) : (
                  <Board turn={visit} party={party} />
                )}
              </div>
            </div>
          </div>
          <Air />
          <div className={styles.near}>
            <Guests take={take} wait={take ? 1500 : 4200} />
          </div>
        </div>
        <span className={styles.floor} />
        <div ref={say} className={styles.say} inert={near}>
          <h1 aria-label={`${words.title[0]} ${gold}`}>
            <span className={styles.rise} aria-hidden="true">
              {words.title[0].split(' ').map((word, i) => (
                <span key={word}>
                  <i style={{ animationDelay: `calc(${1500 + i * 130}ms + var(--wait))` }}>
                    {word}
                  </i>{' '}
                </span>
              ))}
            </span>
            <em key={`${kind} ${guest}`} aria-hidden="true" data-again={!!guest || undefined}>
              {gold}
            </em>
          </h1>
          <div className={styles.sell}>
            <p>
              {guest ? (
                `Welcome, ${guest}. ${words.welcomed}`
              ) : (
                <>
                  <Name /> {words.sells}
                </>
              )}
            </p>
            <div className={styles.acts}>
              <a className={frame.button} href="#contact">
                Contact us
              </a>
              {guest ? (
                <button
                  type="button"
                  className={`${frame.button} ${frame.glass}`}
                  onClick={() => {
                    scrollTo({ top: 0, behavior: 'instant' })
                    setNear(true)
                  }}
                >
                  {typed.trim() ? words.nextLink : `Put ${words.put} on it`}
                </button>
              ) : (
                <button
                  type="button"
                  className={`${frame.button} ${frame.glass}`}
                  onClick={() => card.current?.showModal()}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                    <rect x="5" y="2.5" width="14" height="19" rx="2.6" />
                    <path d="M8.6 12.5a3.4 3.4 0 0 1 6.8 0M10.6 12.9a1.4 1.4 0 0 1 2.8 0M9 17.5h6" />
                  </svg>
                  {words.come}
                </button>
              )}
            </div>
          </div>
        </div>
        {near && <Try visit={visit} setVisit={setVisit} cheer={() => setParty((n) => n + 1)} />}
        <div ref={doors} className={doorway.doors} aria-hidden="true">
          <span className={doorway.leaf} />
          <span className={doorway.leaf} />
          <Typed line={words.ready} />
        </div>
      </div>
      <CheckIn card={card} onArrive={arrive} />
    </section>
  )
}
