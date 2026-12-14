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
 * Never: show a guest's name here; stop on a page forever.
 */
'use client'

import { useEffect, useState } from 'react'
import { BRAND_SECONDS, PAGE_SECONDS } from '@amara/shared'
import type { Details } from './link'
import { hasDetails, InfoStrip } from './InfoStrip'
import { tvFonts } from './fonts'
import styles from './show.module.css'

// Amara's own pictures, until the hotel has its own.
export const DEFAULT_SLIDES = [
  { picture: '/img/arrival.webp', eyebrow: 'Welcome', title: 'Make yourself at home' },
  { picture: '/img/lamp.webp', eyebrow: 'Rest', title: 'Take your time' },
  { picture: '/img/reception.webp', eyebrow: 'At your service', title: 'We are here for you' },
]

type Props = { venue: string; room: string; details: Details | undefined }

export function HotelShow({ venue, room, details }: Props) {
  // 0 is the name; then each picture; the last page is "Good to know",
  // when the hotel has told guests anything.
  const count = DEFAULT_SLIDES.length + (hasDetails(details) ? 2 : 1)
  const [at, setAt] = useState(0)

  useEffect(() => {
    const timer = setTimeout(
      () => setAt((now) => (now + 1) % count),
      (at === 0 ? BRAND_SECONDS : PAGE_SECONDS) * 1000,
    )
    return () => clearTimeout(timer)
  }, [at, count])

  const slide = at > 0 && at <= DEFAULT_SLIDES.length ? DEFAULT_SLIDES[at - 1] : null
  const info = at === DEFAULT_SLIDES.length + 1
  const picture = slide?.picture ?? '/img/lamp.webp'

  return (
    <main className={`${styles.show} ${tvFonts}`}>
      <div
        key={picture}
        className={`${styles.photo} ${info ? styles.blurred : ''}`}
        style={{
          backgroundImage: `linear-gradient(90deg, rgba(20, 16, 12, 0.88), rgba(20, 16, 12, 0.35) 70%), linear-gradient(0deg, rgba(20, 16, 12, 0.85), transparent 45%), url('${picture}')`,
        }}
        aria-hidden="true"
      />
      {at !== 0 && <p className={styles.corner}>{venue}</p>}
      <p className={styles.room}>{room}</p>

      {at === 0 && (
        <section key="brand" className={styles.brand} aria-label="Welcome">
          <span className={styles.ring} aria-hidden="true">
            {venue.trim().charAt(0).toUpperCase()}
          </span>
          <h1 className={styles.name}>{venue}</h1>
          <p className={styles.motto}>Welcome</p>
        </section>
      )}

      {slide && (
        <section key={slide.title} className={styles.menu} aria-label={slide.title}>
          <p className={styles.eyebrow}>{slide.eyebrow}</p>
          <h1 className={styles.title}>{slide.title}</h1>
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

      {!info && (
        <p className={styles.dashes} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={i === at ? styles.dashOn : styles.dash} />
          ))}
        </p>
      )}
    </main>
  )
}
