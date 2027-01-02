// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Bottle.tsx: Inventory, told with one bottle. It empties as the visitor
 * scrolls; the shots gone and the shots sold are counted beside it, and they
 * do not agree. Night.tsx says how far it has emptied.
 *
 * The sum: 700 ml at 25 ml a shot is 28 shots. By the end 25 are gone and 22 are
 * sold, so 3 are missing and 3 are left. What is gone is found by counting the
 * bottle, never by watching the pour (docs/product/INVENTORY.md).
 *
 * Never: say the missing ones were stolen. A spill and a free drink look the
 * same; the page only says they were not sold.
 */
import type { CSSProperties } from 'react'
import { usePlace } from './place'
import styles from './bottle.module.css'

const HOLDS = 28
export const GONE = 25
const SOLD = 22

export function Bottle({ gone }: { gone: number }) {
  const { name } = usePlace()
  const sold = Math.min(SOLD, Math.round((gone / GONE) * SOLD))
  const missing = gone - sold
  // The drink stands from 20% of the picture (full) to 89% (empty).
  const top = 20.8 + (gone / HOLDS) * 68
  // Its surface is as wide as the glass is there: the neck, the shoulder, the body.
  const wide = 34 + 44 * Math.sqrt(Math.min(1, Math.max(0, (top - 23.6) / 7)))
  return (
    <>
      <div
        className={styles.bottle}
        style={{ '--top': `${top}%`, '--wide': `${wide}%` } as CSSProperties}
        aria-hidden="true"
      >
        {/* eslint-disable @next/next/no-img-element */}
        <img src="/img/home/bottle-empty.webp" alt="" loading="lazy" />
        <img className={styles.drink} src="/img/home/bottle-full.webp" alt="" loading="lazy" />
        <i className={styles.face} />
        <img className={styles.paper} src="/img/home/bottle-full.webp" alt="" loading="lazy" />
        {/* eslint-enable @next/next/no-img-element */}
        <span className={styles.label}>
          <b style={{ '--name': name.length > 26 ? '8cqw' : undefined } as CSSProperties}>{name}</b>
          700 ml, {HOLDS} shots
        </span>
      </div>
      <dl className={styles.count}>
        <div>
          <dt>Gone from the bottle</dt>
          <dd>{gone}</dd>
        </div>
        <div>
          <dt>Sold</dt>
          <dd>{sold}</dd>
        </div>
        <div className={styles.gap} data-gap={missing > 0 || undefined}>
          <dt>Not accounted for</dt>
          <dd>{missing}</dd>
        </div>
      </dl>
    </>
  )
}
