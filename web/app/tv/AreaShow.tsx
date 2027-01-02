// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/AreaShow.tsx: a TV in the gym, the cinema or the lobby, and an advert TV.
 * The hotel's name, then its pictures, this area's first (the database orders
 * them), with the Private Opinions code in the corner. An advert TV plays its
 * adverts and nothing else, each one whole, as an advert has writing on it.
 *
 * Why: Anthony, 2026-12-30: "gym TV", "cinema TV", "advert areas". These TVs
 * are nobody's own, so they greet everybody and nobody by name.
 *
 * Never: show a guest's name, open the Concierge, or crop an advert.
 */
'use client'

import { useEffect, useState } from 'react'
import { BRAND_SECONDS, PAGE_SECONDS } from '@amara/shared'
import type { Show } from './link'
import { AreaCode } from './AreaCode'
import { Monogram } from './Monogram'
import { DEFAULT_SLIDES, backdrop, ownSlides } from './slides'
import { tvFonts } from './fonts'
import styles from './show.module.css'
import own from './area.module.css'

export function AreaShow({ venue, area, show }: { venue: string; area: string; show: Show }) {
  const photos = show.photos ?? []
  const adverts = show.area === 'adverts' && photos[0]?.label === 'adverts'
  const slides = photos.length ? ownSlides(photos) : DEFAULT_SLIDES
  // The name, then each picture. Adverts have no name page between them.
  const first = adverts ? 1 : 0
  const count = slides.length + 1
  const [at, setAt] = useState(first)
  const here = at < count && at >= first ? at : first

  useEffect(() => {
    if (adverts && slides.length === 1) return
    const timer = setTimeout(
      () => setAt(here + 1 < count ? here + 1 : first),
      (here === 0 ? BRAND_SECONDS : PAGE_SECONDS) * 1000,
    )
    return () => clearTimeout(timer)
  }, [here, count, first, adverts, slides.length])

  const slide = here > 0 ? slides[here - 1]! : null
  const plate = slide !== null && photos.length === 0
  const picture = slide?.picture ?? backdrop(photos)

  return (
    <main className={`${styles.show} ${tvFonts}`}>
      <div
        key={picture}
        className={`${styles.photo} ${plate || adverts ? styles.blurred : ''}`}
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
      {adverts && slide ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={picture} className={own.advert} src={picture} alt={slide.title || 'Advert'} />
      ) : (
        <>
          <div
            className={`${styles.shade} ${plate ? '' : slide ? styles.shadeLow : styles.shadeName}`}
            aria-hidden="true"
          />
          {slide && <p className={styles.corner}>{venue}</p>}
          {show.area !== 'adverts' && <p className={styles.room}>{area}</p>}
        </>
      )}

      {!slide && (
        <section key="brand" className={styles.brand} aria-label="Welcome">
          <Monogram venue={venue} className={styles.ring} />
          <h1 className={styles.name}>{venue}</h1>
          <p className={styles.motto}>Welcome</p>
        </section>
      )}
      {slide && !adverts && (
        <section
          key={`${here}-${slide.picture}`}
          className={`${styles.menu} ${styles.beside}`}
          aria-label={slide.title || `Picture ${here}`}
        >
          {slide.eyebrow && <p className={styles.eyebrow}>{slide.eyebrow}</p>}
          {slide.title && <h1 className={styles.title}>{slide.title}</h1>}
        </section>
      )}

      {slide && show.area !== 'adverts' && <AreaCode venue={venue} code={show.opinionsCode} />}
      {!adverts && (
        <p className={styles.dashes} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className={i === here ? styles.dashOn : styles.dash} />
          ))}
        </p>
      )}
    </main>
  )
}
