// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/RestaurantShow.tsx: what a restaurant's screen shows, all day, in
 * Anthony's TV design (TV-APP.md section 6):
 *   1. the restaurant's name, in spaced capitals inside a gold ring;
 *   2. the menu, one section at a time, each dish with its price;
 *   3. every N minutes (the restaurant's setting, 1 hour by default), the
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
import { Qr } from './Qr'
import { tvFonts } from './fonts'
import styles from './show.module.css'

// When this TV last thanked the room, kept on the TV so a reload or a lost
// connection does not start the hour again.
export const THANKS_KEY = 'amara-guest-tv-thanks'
// Where the QR code leads: Private Opinions on the guest's phone (PLAN.md
// section 3, BUILD 4.1), with this screen's or stay's code, so the opinion
// reaches the right place. Without a code the page says the link closed.
export const OPINIONS_PATH = '/o/'

export function opinionsAddress(origin: string, code: string | null | undefined): string {
  return code && /^[0-9a-f]{32}$/.test(code)
    ? `${origin}${OPINIONS_PATH}?c=${code}`
    : `${origin}${OPINIONS_PATH}`
}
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

export function RestaurantShow({ venue, show }: { venue: string; show: Show }) {
  const pages = useMemo(() => menuPages(show.dishes), [show.dishes])
  // 0 is the name; 1 onwards are the menu's pages; -1 is the thank-you.
  const [at, setAt] = useState(0)
  const [after, setAfter] = useState(0)
  const [url, setUrl] = useState('')

  useEffect(() => {
    // Start this TV's hour now if it has never thanked the room.
    lastThanks()
    void Promise.resolve().then(() => setUrl(opinionsAddress(location.origin, show.opinionsCode)))
  }, [show.opinionsCode])

  // ===== 1. Move on when the page's time is up ===============================
  useEffect(() => {
    const seconds = at === -1 ? THANK_YOU_SECONDS : at === 0 ? BRAND_SECONDS : PAGE_SECONDS
    const timer = setTimeout(() => {
      const count = pages.length + 1
      const next = at === -1 ? after : (at + 1) % count
      if (at !== -1 && thanksDue(lastThanks(), Date.now(), show.thankYouMinutes)) {
        localStorage.setItem(THANKS_KEY, String(Date.now()))
        setAfter(next)
        setAt(-1)
      } else setAt(next)
    }, seconds * 1000)
    return () => clearTimeout(timer)
  }, [at, after, pages.length, show.thankYouMinutes])

  // The menu changed under us (a dish sold out): never point past its end.
  const here = at > pages.length ? 0 : at
  const page = here > 0 ? pages[here - 1] : null

  // ===== 2. The screen =======================================================
  return (
    <main className={`${styles.show} ${tvFonts}`}>
      {here === 0 ? (
        <div className={styles.light} aria-hidden="true" />
      ) : (
        <>
          <div
            className={`${styles.photo} ${styles.blurred}`}
            style={{ backgroundImage: "url('/img/dining.webp')" }}
            aria-hidden="true"
          />
          {page && (
            <div
              className={`${styles.plate} ${styles.narrow}`}
              style={{ backgroundImage: "url('/img/dining.webp')" }}
              aria-hidden="true"
            />
          )}
          <div className={`${styles.shade} ${page ? '' : styles.shadeSoft}`} aria-hidden="true" />
        </>
      )}
      {here !== 0 && <p className={styles.corner}>{venue}</p>}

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
                <span className={styles.dishName}>{dish.name}</span>
                <span className={styles.leader} aria-hidden="true" />
                <span className={styles.price}>{formatPrice(dish.priceMinor, show.currency)}</span>
                {dish.note && <span className={styles.note}>{dish.note}</span>}
              </li>
            ))}
          </ul>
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
          <figure className={styles.card}>
            {url && <Qr value={url} label="QR code for Private Opinions" />}
            <figcaption>Scan with your phone camera</figcaption>
          </figure>
        </section>
      )}

      {pages.length > 0 && here !== -1 && pages.length < MAX_DASHES && (
        <p className={styles.dashes} aria-hidden="true">
          {[0, ...pages.map((_, i) => i + 1)].map((i) => (
            <span key={i} className={i === here ? styles.dashOn : styles.dash} />
          ))}
        </p>
      )}
      {/* A long menu: a count, as dashes would run off the screen. */}
      {pages.length >= MAX_DASHES && here > 0 && (
        <p className={`${styles.dashes} ${styles.count}`} aria-hidden="true">
          {here} / {pages.length}
        </p>
      )}
    </main>
  )
}
