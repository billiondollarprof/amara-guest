// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Table.tsx: restaurants, in daylight. The one milk coloured room of the
 * page, with a dinner photo and the restaurant's own screen over its edge.
 *
 * Why: half of the people AmaraGuest is for have no rooms at all, and they
 * should see themselves too. The change of light also rests the eye before
 * the last part.
 *
 * Never: show a price or a made up offer.
 */
'use client'

import { useScene } from './motion'
import { usePlace } from './place'
import styles from './table.module.css'

const TONIGHT = ['Grilled sea bass', 'Jollof rice', 'Ribeye steak', 'Warm chocolate cake'] as const

export function Table() {
  const { typed, name } = usePlace()
  const ref = useScene<HTMLDivElement>(0)
  return (
    <section className={styles.table} id="restaurants">
      <div ref={ref} className={styles.in}>
        <div className={styles.photo}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/img/home/dinner.webp"
            alt="Friends at dinner in a warm, low lit restaurant"
            loading="lazy"
          />
        </div>
        <div className={styles.board} data-r>
          <p className={styles.place}>{typed.trim() ? name : 'Your Restaurant'}</p>
          <p className={styles.tonight}>On the menu tonight</p>
          <ul>
            {TONIGHT.map((dish) => (
              <li key={dish}>{dish}</li>
            ))}
          </ul>
        </div>
        <div className={styles.words}>
          <h2 data-r>
            A restaurant <em>without rooms?</em>
          </h2>
          <p data-r>
            AmaraGuest works there too. Your dishes show on your own screens, guests tell you
            privately how it was, and when your team counts the bar, you see the gap.
          </p>
          <p data-r>
            A hotel with a restaurant inside gets both, and a guest&apos;s dinner lands on their
            room bill.
          </p>
        </div>
      </div>
    </section>
  )
}
