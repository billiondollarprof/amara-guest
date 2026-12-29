// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/HotelShow.tsx: what a hotel room's TV shows between welcomes, in
 * Anthony's TV design (TV-APP.md section 6): the hotel's name in a gold
 * ring, then slow full screen pictures, each with a small word above a big
 * title, then a page of what guests are told (Wi-Fi, times, numbers to
 * dial). Round and round, with progress dashes.
 *
 * The name is text over the picture, never part of it, so a hotel with no
 * pictures of its own still gets the full design. Until a hotel uploads
 * its own (BUILD 3.2), Amara's own pictures play, with titles that claim
 * nothing about the hotel (no "our pool" over a pool it may not have).
 *
 * While somebody is staying and has not answered, each round ends on the card
 * that asks how they are doing. Once the stay is 24 hours old (opinionsDue), the next time
 * the TV wakes, or the loop comes round, it shows the Private Opinions card
 * for about 3 minutes (BUILD 3.4): the question, and a QR code to /o/ on an
 * ivory card with a gold frame, over a blurred photo. Once per wake, then
 * the loop carries on.
 *
 * Any press of the remote opens the Concierge, but Up and Back light
 * "Exit app", top left (ExitButton.tsx). The Concierge (BUILD 4.2,
 * _concierge/Concierge.tsx) holds the loop, which carries on when
 * the guest presses Back, or after a minute with no press.
 *
 * Never: show a guest's name here; stop on a page forever.
 */
'use client'

import { useEffect, useState } from 'react'
import {
  BRAND_SECONDS,
  isArrow,
  isBack,
  isOk,
  isPress,
  PAGE_SECONDS,
  STAY_CARD_SECONDS,
  STAY_CARD_WORDS,
} from '@amara/shared'
import { Concierge } from './_concierge/Concierge'
import { TileIcon } from './_concierge/TileIcon'
import type { Details } from './link'
import { hasDetails, InfoStrip } from './InfoStrip'
import { Monogram } from './Monogram'
import { ExitButton } from './ExitButton'
import { Qr } from './Qr'
import { opinionsAddress } from './RestaurantShow'
import { tvFonts } from './fonts'
import styles from './show.module.css'

// Amara's own pictures, until the hotel has its own.
export const DEFAULT_SLIDES = [
  { picture: '/img/arrival.webp', eyebrow: 'Welcome', title: 'Make yourself at home' },
  { picture: '/img/lamp.webp', eyebrow: 'Rest', title: 'Take your time' },
  { picture: '/img/reception.webp', eyebrow: 'At your service', title: 'We are here for you' },
]

// Behind the welcome and the hotel's name: the hotel's own first picture, or
// a hotel at dusk with no name on it.
export const DEFAULT_BACKDROP = '/img/hotel-dusk.webp'
export function backdrop(photos: { key: string }[] = []): string {
  return photos[0] ? `/api/photos/${photos[0].key}` : DEFAULT_BACKDROP
}

// Long enough to find a phone and scan the code.
const CARD_SECONDS = 25
// "Exit app" goes quiet again after this long with no press.
const EXIT_LIT_MS = 15_000

type Props = {
  venue: string
  room: string
  details: Details | undefined
  // For the prices on the kitchen's menu in the Concierge.
  currency?: string
  opinionsDue?: boolean
  opinionsCode?: string | null
  // The hotel's own pictures (BUILD 3.2); empty plays Amara's.
  photos?: { key: string; title: string | null }[]
  // The welcome was closed with a press: open on the Concierge.
  startOpen?: boolean
  onExit: () => void
}

type Slide = { picture: string; eyebrow: string; title: string }

export function HotelShow({
  venue,
  room,
  details,
  currency = 'NGN',
  opinionsDue = false,
  opinionsCode,
  photos = [],
  startOpen = false,
  onExit,
}: Props) {
  // The hotel's own pictures with their titles, else Amara's.
  const slides: Slide[] = photos.length
    ? photos.map((p) => ({ picture: `/api/photos/${p.key}`, eyebrow: '', title: p.title ?? '' }))
    : DEFAULT_SLIDES
  // 0 is the name; then each picture; the last page is "Good to know",
  // when the hotel has told guests anything.
  const pages = slides.length + (hasDetails(details) ? 2 : 1)
  // While somebody is staying and has not answered yet, the card that asks
  // how they are doing, with the code to order from, ends each round.
  const count = pages + (opinionsCode ? 1 : 0)
  const [at, setAt] = useState(0)
  // The Private Opinions card: showing now, and shown already this wake.
  const [asking, setAsking] = useState(opinionsDue)
  const [asked, setAsked] = useState(false)
  const [url, setUrl] = useState('')
  // The Concierge is open (BUILD 4.2).
  const [helping, setHelping] = useState(startOpen)
  // "Exit app" is lit.
  const [lit, setLit] = useState(false)

  useEffect(() => {
    void Promise.resolve().then(() => setUrl(opinionsAddress(location.origin, opinionsCode)))
  }, [opinionsCode])

  // ===== 0. The remote opens the Concierge ====================================
  useEffect(() => {
    // Capture: heard before the Concierge, which leaves a key taken here.
    const onKey = (e: KeyboardEvent) => {
      if (lit) {
        if (!isOk(e.key) && !isBack(e.key) && !isArrow(e.key)) return
        e.preventDefault()
        if (isOk(e.key)) onExit()
        else if (e.key !== 'ArrowUp') setLit(false)
        return
      }
      if (helping || !isPress(e.key)) return
      e.preventDefault()
      if (isBack(e.key) || e.key === 'ArrowUp') setLit(true)
      else setHelping(true)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [helping, lit, onExit])
  useEffect(() => {
    if (!lit) return
    const timer = setTimeout(() => setLit(false), EXIT_LIT_MS)
    return () => clearTimeout(timer)
  }, [lit])

  // ===== 1. Move on when the page's time is up ===============================
  useEffect(() => {
    // The loop waits while the guest uses the Concierge.
    if (helping) return
    if (asking) {
      const timer = setTimeout(() => {
        setAsking(false)
        setAsked(true)
      }, STAY_CARD_SECONDS * 1000)
      return () => clearTimeout(timer)
    }
    const timer = setTimeout(
      () => {
        // The stay turned 24 hours old while the loop played: ask now.
        if (opinionsDue && !asked) setAsking(true)
        else setAt((now) => (now + 1) % count)
      },
      (at === 0 ? BRAND_SECONDS : at === pages ? CARD_SECONDS : PAGE_SECONDS) * 1000,
    )
    return () => clearTimeout(timer)
  }, [at, count, pages, asking, asked, opinionsDue, helping])

  // A picture removed while the loop plays: never point past the end.
  const here = at < count ? at : 0
  const card = !helping && (asking || (Boolean(opinionsCode) && here === pages))
  const slide = !helping && !asking && here > 0 && here <= slides.length ? slides[here - 1] : null
  const info = !helping && !asking && here === slides.length + 1 && here < pages
  // The hotel's name stands on its picture; Good to know and the Concierge
  // have many words, so theirs is soft and darker.
  const brand = here === 0 && !asking && !helping
  const soft = helping || info || card
  const picture = slide?.picture ?? backdrop(photos)
  // Amara's own pictures are square: they stand whole on the right, sharp, and
  // the words have the left. A hotel's own picture fills the screen.
  const plate = Boolean(slide) && !photos.length

  return (
    <main className={`${styles.show} ${tvFonts}`}>
      <div
        key={picture}
        className={`${styles.photo} ${plate || soft ? styles.blurred : ''}`}
        style={{ backgroundImage: `url('${picture}')` }}
        aria-hidden="true"
      />
      {plate && (
        <div
          key={`plate-${picture}`}
          className={`${styles.plate} ${picture.endsWith('lamp.webp') ? styles.lamp : ''}`}
          style={{ backgroundImage: `url('${picture}')` }}
          aria-hidden="true"
        />
      )}
      <div
        className={`${styles.shade} ${
          plate
            ? ''
            : slide
              ? styles.shadeLow
              : brand
                ? styles.shadeName
                : card
                  ? styles.shadeSoft
                  : styles.shadeDeep
        }`}
        aria-hidden="true"
      />
      <ExitButton lit={lit} onExit={onExit} />
      {!brand && <p className={`${styles.corner} ${styles.middle}`}>{venue}</p>}
      <p className={styles.room}>{room}</p>

      {helping && (
        <Concierge
          details={details}
          currency={currency}
          away={lit}
          onUp={() => setLit(true)}
          onClose={() => {
            setHelping(false)
            setLit(false)
          }}
        />
      )}

      {brand && (
        <section key="brand" className={styles.brand} aria-label="Welcome">
          <Monogram venue={venue} className={styles.ring} />
          <h1 className={styles.name}>{venue}</h1>
          <p className={styles.motto}>Welcome</p>
        </section>
      )}

      {slide && (
        <section
          key={`${here}-${slide.picture}`}
          className={`${styles.menu} ${plate ? styles.beside : ''}`}
          aria-label={slide.title || `Picture ${here}`}
        >
          {slide.eyebrow && <p className={styles.eyebrow}>{slide.eyebrow}</p>}
          {slide.title && <h1 className={styles.title}>{slide.title}</h1>}
        </section>
      )}

      {info && (
        <section
          key="info"
          className={`${styles.menu} ${styles.wide}`}
          aria-label="Good to know page"
        >
          <p className={styles.eyebrow}>While you stay</p>
          <h1 className={styles.title}>Good to know</h1>
          <InfoStrip details={details} inline />
        </section>
      )}

      {card && (
        <section key="opinions" className={styles.thanks} aria-label="Private Opinions">
          <div className={styles.thanksWords}>
            <p className={styles.eyebrow}>{STAY_CARD_WORDS.eyebrow}</p>
            <h1 className={styles.thanksTitle}>{STAY_CARD_WORDS.title}</h1>
            <ul className={styles.twoWays}>
              <li>
                <TileIcon name="talk" />
                <span>
                  <b>{STAY_CARD_WORDS.tell}</b>
                  {STAY_CARD_WORDS.tellLine}
                </span>
              </li>
              <li>
                <TileIcon name="desk" />
                <span>
                  <b>{STAY_CARD_WORDS.need}</b>
                  {STAY_CARD_WORDS.needLine}
                </span>
              </li>
            </ul>
          </div>
          <figure className={styles.card}>
            {url && <Qr value={url} label="QR code for Private Opinions and ordering" />}
            <figcaption>{STAY_CARD_WORDS.scan}</figcaption>
          </figure>
        </section>
      )}

      {!helping && (
        <button type="button" className={styles.press} onClick={() => setHelping(true)}>
          Press <kbd>OK</kbd> {lit ? 'to exit' : 'for the Concierge'}
        </button>
      )}

      {!info && !card && !helping && (
        <p className={styles.dashes} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={i === here ? styles.dashOn : styles.dash} />
          ))}
        </p>
      )}
    </main>
  )
}
