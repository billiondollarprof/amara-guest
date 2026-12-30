// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/RestaurantShow.tsx: what a restaurant's screen, and a TV in a hotel's
 * restaurant or bar, shows, all day, in Anthony's TV design (TV-APP.md section 6):
 *   1. the restaurant's name, in spaced capitals inside a gold ring;
 *   2. the menu, one section at a time, each dish with its price;
 *      with the pictures of those dishes, one after another, the dish lit;
 *   3. its own pictures, or while it has no menu and none, our food pictures
 *      with no price;
 *   4. every N minutes (the restaurant's setting, 1 hour by default), the
 *      thank-you to the room with the Private Opinions QR code.
 * The name is text over the picture, never part of it, so a restaurant
 * with no pictures of its own still gets the full design.
 *
 * Why: Anthony, 2026-12-14: the screens show "the kind of cuisines they
 * have" with prices, and thank the room hourly, naming nobody.
 *
 * Never: name a guest; show a sold out or removed dish (the database
 * leaves them out); stop on a page forever.
 */
'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  BRAND_SECONDS,
  formatPrice,
  menuPages,
  PAGE_SECONDS,
  THANK_YOU_SECONDS,
  THANK_YOU_WORDS,
  thanksDue,
} from '@amara/shared'
import type { Show } from './link'
import { Monogram } from './Monogram'
import { QrCard } from './QrCard'
import { AreaCode } from './AreaCode'
import { DEFAULT_FOOD, DINING, opinionsAddress, ownSlides, photoOf } from './slides'
import { tvFonts } from './fonts'
import styles from './show.module.css'
import own from './area.module.css'

// How long each dish's picture holds.
const DISH_SECONDS = 6

// When this TV last thanked the room, kept on the TV so a reload or a lost
// connection does not start the hour again.
export const THANKS_KEY = 'amara-guest-tv-thanks'
// More pages than this and the dashes become a count ("3 / 40").
const MAX_DASHES = 15

function lastThanks(): number {
  const kept = Number(localStorage.getItem(THANKS_KEY))
  if (kept > 0 && kept <= Date.now()) return kept
  // A TV that has never thanked the room starts its hour now.
  const now = Date.now()
  localStorage.setItem(THANKS_KEY, String(now))
  return now
}

// area: the TV is in a hotel's restaurant or bar, so its code stays up.
type Props = { venue: string; show: Show; area?: string }

export function RestaurantShow({ venue, show, area }: Props) {
  const pages = useMemo(() => menuPages(show.dishes), [show.dishes])
  const photos = show.photos
  const slides = useMemo(
    () => (photos?.length ? ownSlides(photos) : pages.length ? [] : DEFAULT_FOOD),
    [photos, pages.length],
  )
  // 0 is the name; then the menu's pages, then pictures; -1 is the thank-you.
  const [at, setAt] = useState(0)
  const [after, setAfter] = useState(0)
  const [url, setUrl] = useState('')

  useEffect(() => {
    // Start this TV's hour now if it has never thanked the room.
    lastThanks()
    void Promise.resolve().then(() => setUrl(opinionsAddress(location.origin, show.opinionsCode)))
  }, [show.opinionsCode])

  // The menu changed under us (a dish sold out): never point past its end.
  const all = pages.length + slides.length
  const here = at > all ? 0 : at
  const page = here > 0 && here <= pages.length ? pages[here - 1]! : null
  const slide = here > pages.length ? slides[here - pages.length - 1]! : null
  // The dishes on this page that have a picture, shown one after another.
  const seen = page ? page.dishes.filter((d) => d.photo) : []
  const seconds =
    here === -1
      ? THANK_YOU_SECONDS
      : here === 0
        ? BRAND_SECONDS
        : Math.max(PAGE_SECONDS, seen.length * DISH_SECONDS)
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (seen.length < 2) return
    const timer = setInterval(() => setTurn((n) => n + 1), DISH_SECONDS * 1000)
    return () => {
      clearInterval(timer)
      setTurn(0)
    }
  }, [here, seen.length])
  const dishNow = seen.length ? seen[turn % seen.length]! : null

  // ===== 1. Move on when the page's time is up ===============================
  useEffect(() => {
    const timer = setTimeout(() => {
      const count = all + 1
      const next = at === -1 ? after : (at + 1) % count
      if (at !== -1 && thanksDue(lastThanks(), Date.now(), show.thankYouMinutes)) {
        localStorage.setItem(THANKS_KEY, String(Date.now()))
        setAfter(next)
        setAt(-1)
      } else setAt(next)
    }, seconds * 1000)
    return () => clearTimeout(timer)
  }, [at, after, all, seconds, show.thankYouMinutes])

  // A restaurant's own picture fills the screen; ours is square, on the right.
  const ownPicture = slide !== null && Boolean(photos?.length)

  // ===== 2. The screen =======================================================
  return (
    <main className={`${styles.show} ${tvFonts}`}>
      {here === 0 ? (
        <div className={styles.light} aria-hidden="true" />
      ) : (
        <>
          <div
            key={slide?.picture ?? 'behind'}
            className={`${styles.photo} ${ownPicture ? '' : styles.blurred}`}
            style={{ backgroundImage: `url('${slide?.picture ?? DINING}')` }}
            aria-hidden="true"
          />
          {dishNow ? (
            <div key={dishNow.photo} className={own.dishPhoto} aria-hidden="true">
              <div style={{ backgroundImage: `url('${photoOf(dishNow.photo!)}')` }} />
            </div>
          ) : (
            (page || (slide && !ownPicture)) && (
              <div
                key={slide?.picture ?? 'plate'}
                className={`${styles.plate} ${page ? styles.narrow : ''}`}
                style={{ backgroundImage: `url('${slide?.picture ?? DINING}')` }}
                aria-hidden="true"
              />
            )
          )}
          <div
            className={`${styles.shade} ${ownPicture ? styles.shadeLow : here === -1 ? styles.shadeSoft : ''}`}
            aria-hidden="true"
          />
        </>
      )}
      {here !== 0 && <p className={styles.corner}>{venue}</p>}
      {area && here !== -1 && <p className={styles.room}>{area}</p>}

      {here === 0 && (
        <section key="brand" className={styles.brand} aria-label="Welcome">
          <Monogram venue={venue} className={styles.ring} />
          <h1 className={styles.name}>{venue}</h1>
          <p className={styles.motto}>{pages.length ? 'Our menu' : 'Welcome'}</p>
        </section>
      )}

      {page && (
        <section
          key={`${page.section}-${page.part}`}
          className={`${styles.menu} ${styles.dining}`}
          aria-label={`Menu, ${page.section}`}
        >
          <p className={styles.eyebrow}>Menu</p>
          <h1 className={styles.title}>
            {page.section}
            {page.parts > 1 && (
              <span className={styles.part}>
                {page.part} of {page.parts}
              </span>
            )}
          </h1>
          <ul className={styles.dishes}>
            {page.dishes.map((dish, i) => (
              <li key={`${dish.name}-${i}`} className={styles.dish}>
                <span className={`${styles.dishName} ${dish === dishNow ? own.lit : ''}`}>
                  {dish.name}
                </span>
                <span className={styles.leader} aria-hidden="true" />
                <span className={styles.price}>{formatPrice(dish.priceMinor, show.currency)}</span>
                {dish.note && <span className={styles.note}>{dish.note}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {slide && (slide.title || slide.eyebrow) && (
        <section
          key={slide.picture}
          className={`${styles.menu} ${styles.beside}`}
          aria-label={slide.title}
        >
          {slide.eyebrow && <p className={styles.eyebrow}>{slide.eyebrow}</p>}
          <h1 className={styles.title}>{slide.title}</h1>
        </section>
      )}

      {here === -1 && (
        <section key="thanks" className={styles.thanks} aria-label="Thank you">
          <div className={styles.thanksWords}>
            <p className={styles.eyebrow}>{THANK_YOU_WORDS.eyebrow}</p>
            <h1 className={styles.thanksTitle}>{THANK_YOU_WORDS.title}</h1>
            <p className={styles.thanksLine}>{THANK_YOU_WORDS.line}</p>
            <p className={styles.small}>{THANK_YOU_WORDS.small}</p>
          </div>
          {url && (
            <QrCard
              size="large"
              value={url}
              label="QR code for Private Opinions"
              title="Scan with your phone"
              seal={<Monogram venue={venue} />}
            />
          )}
        </section>
      )}

      {area && here > 0 && <AreaCode venue={venue} code={show.opinionsCode} />}
      {all > 0 && here !== -1 && all < MAX_DASHES && (
        <p className={styles.dashes} aria-hidden="true">
          {Array.from({ length: all + 1 }, (_, i) => (
            <span key={i} className={i === here ? styles.dashOn : styles.dash} />
          ))}
        </p>
      )}
      {/* A long menu: a count, as dashes would run off the screen. */}
      {all >= MAX_DASHES && here > 0 && (
        <p className={`${styles.dashes} ${styles.count}`} aria-hidden="true">
          {here} / {all}
        </p>
      )}
    </main>
  )
}
