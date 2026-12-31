// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/page.tsx: what a room's TV shows. Before pairing: a QR code staff scan
 * with a phone, and the same 6 letters to type (staff tvs/). After: the room it belongs to, and when a
 * guest checks in, their welcome, once (Welcome.tsx). A restaurant's
 * screen shows its menu and the hourly thank-you (RestaurantShow.tsx).
 * A TV in one of the hotel's areas shows that area's menu or pictures
 * (AreaShow.tsx), and nobody's name. A hotel's screen, between welcomes, plays its loop (HotelShow.tsx). A
 * paired TV keeps a live line to its venue (live.ts) and asks again at once
 * when the line says "look", when the TV wakes, or when the network is back.
 * All of it happens behind the screen: a lost network changes nothing on it.
 *
 * Why: tv.amaraguest.com is opened once on each TV and left there; it must
 * look after itself, with nobody to press anything.
 *
 * Never: show a guest's name before the TV is paired, or ask anyone at the
 * TV to type.
 */
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ask,
  askShow,
  markSeen,
  nextAskIn,
  seenHere,
  shownAfter,
  TOKEN_KEY,
  type Show,
  type TvState,
} from './link'
import { openLine } from './live'
import { BootScreen } from '@/lib/brand/BootScreen'
import { LogoMark } from '@/lib/brand/Logo'
import { Away } from './Away'
import { AreaShow } from './AreaShow'
import { HotelShow } from './HotelShow'
import { RestaurantShow } from './RestaurantShow'
import { backdrop } from './slides'
import { Qr } from './Qr'
import { Welcome } from './Welcome'
import { pairAddress } from '@/lib/venues/tvs'
import styles from './tv.module.css'

// Before the TV knows what to show: "Room 101", but "Restaurant", not "Room
// Restaurant".
const placeName = (number: string) => (/^\w?\d/.test(number) ? `Room ${number}` : number)

export default function TvPage() {
  const [state, setState] = useState<TvState>({ kind: 'starting' })
  // The welcome closed on this TV just now, before the next ask confirms it.
  const [closed, setClosed] = useState<string | null>(null)

  // The guest pressed a button on the welcome: open on the Concierge. Or
  // chose Exit app: get out of the way.
  const [open, setOpen] = useState(false)
  const [away, setAway] = useState(false)
  // In our own Android app (tv-app/) that address is never fetched: the app
  // sees it and opens the list of what this TV can play.
  const leave = useCallback(() => {
    if (navigator.userAgent.includes('AmaraGuestTV/')) location.assign('/tv/leave')
    else setAway(true)
  }, [])
  const comeBack = useCallback(() => {
    setOpen(false)
    setAway(false)
  }, [])

  // The welcome and the pictures fade in, so what is behind them is dark too: the
  // staff app's ivory would flash in a dark room.
  useEffect(() => {
    document.documentElement.style.background = '#14100c'
    return () => {
      document.documentElement.style.background = ''
    }
  }, [])

  // Only the first opening after the welcome: not again after a lost network.
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => setOpen(false), 10_000)
    return () => clearTimeout(timer)
  }, [open])

  // Each "look" from the line, each wake and each return of the network
  // adds one, and both asks below run again at once.
  const [poke, setPoke] = useState(0)
  const [live, setLive] = useState(false)
  const liveRef = useRef(false)

  // ===== 1. Ask, then ask again on the state's own rhythm ====================
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let stopped = false
    const run = async () => {
      const next = await ask()
      if (stopped) return
      setState((now) => shownAfter(now, next))
      timer = setTimeout(() => void run(), nextAskIn(next, liveRef.current) * 1000)
    }
    void run()
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [poke])

  // ===== 2. What to show between welcomes, asked once a minute =============
  const paired = state.kind === 'paired'
  const [show, setShow] = useState<Show | null>(null)
  useEffect(() => {
    if (!paired) return
    let stopped = false
    const run = async () => {
      const next = await askShow()
      if (!stopped && next) setShow(next)
    }
    void run()
    const timer = setInterval(() => void run(), live ? 300_000 : 60_000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [paired, poke, live])

  // ===== 2b. The live line, and waking ======================================
  useEffect(() => {
    const token = paired ? localStorage.getItem(TOKEN_KEY) : null
    if (!token) return
    const line = openLine(
      token,
      () => setPoke((n) => n + 1),
      (up) => {
        // A line that drops may have missed a word: ask now, and from now
        // on every minute again until it is back.
        const dropped = liveRef.current && !up
        liveRef.current = up
        setLive(up)
        if (dropped) setPoke((n) => n + 1)
      },
    )
    return () => line.close()
  }, [paired])
  useEffect(() => {
    const wake = () => {
      if (document.visibilityState !== 'visible') return
      setPoke((n) => n + 1)
      comeBack()
    }
    document.addEventListener('visibilitychange', wake)
    const online = () => setPoke((n) => n + 1)
    window.addEventListener('online', online)
    return () => {
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', online)
    }
  }, [comeBack])

  // ===== 3. A welcome due here, unless this TV has already shown it ==========
  const due = state.kind === 'paired' ? state.welcome : null
  const shownHere = due !== null && (due.stayId === closed || seenHere(due.stayId))
  useEffect(() => {
    // Shown here but the database did not hear: tell it again.
    if (due && shownHere) void markSeen(due.stayId)
  }, [due, shownHere])

  if (state.kind === 'paired' && due && !shownHere)
    return (
      <Welcome
        key={due.stayId}
        welcome={due}
        venue={state.venue}
        details={show?.details}
        picture={show?.kind === 'hotel' ? backdrop(show.photos) : undefined}
        onDone={(next) => {
          setOpen(next === 'concierge')
          if (next === 'exit') leave()
          setClosed(due.stayId)
          void markSeen(due.stayId)
        }}
      />
    )

  if (state.kind === 'paired' && away) return <Away venue={state.venue} onBack={comeBack} />

  if (state.kind === 'paired' && show?.area) {
    const menu = show.area === 'restaurant' || show.area === 'bar'
    return menu ? (
      <RestaurantShow venue={state.venue} show={show} area={state.room} />
    ) : (
      <AreaShow venue={state.venue} area={state.room} show={show} />
    )
  }
  if (state.kind === 'paired' && show?.kind === 'restaurant')
    return <RestaurantShow venue={state.venue} show={show} />
  if (state.kind === 'paired' && show?.kind === 'hotel')
    return (
      <HotelShow
        venue={state.venue}
        room={state.roomName ?? `Room ${state.room}`}
        details={show.details}
        currency={show.currency}
        opinionsDue={show.opinionsDue === true}
        opinionsCode={show.opinionsCode}
        photos={show.photos}
        startOpen={open}
        onExit={leave}
      />
    )

  // ===== 4. The screen =======================================================
  return (
    <main className={styles.screen}>
      {state.kind === 'starting' && <BootScreen />}
      <p className={styles.mark}>
        <LogoMark size={64} label="AmaraGuest" />
      </p>
      {state.kind === 'offline' && (
        <p className={styles.quiet} role="status">
          Connecting to the internet…
        </p>
      )}
      {state.kind === 'code' && (
        <section className={styles.centre} aria-label="Pair this TV">
          <h1 className={styles.title}>Pair this TV</h1>
          <div className={styles.ways}>
            <span className={styles.plate}>
              <Qr value={pairAddress(state.code)} label="Scan to pair this TV" />
            </span>
            <span className={styles.or}>or</span>
            <p className={styles.code} aria-label={`Code ${state.code.split('').join(' ')}`}>
              {state.code.split('').map((letter, i) => (
                <span key={i} className={styles.letter}>
                  {letter}
                </span>
              ))}
            </p>
            <p className={styles.scan}>Staff: open AmaraGuest, press Pair a TV, then Scan the TV</p>
            <p className={styles.type}>Or type these letters there</p>
          </div>
        </section>
      )}
      {state.kind === 'paired' && (
        <section className={styles.centre} aria-label="This TV is ready">
          <h1 className={styles.title}>{state.roomName ?? placeName(state.room)}</h1>
          <p className={styles.how}>{state.venue}. This TV is ready to welcome your guests.</p>
        </section>
      )}
    </main>
  )
}
