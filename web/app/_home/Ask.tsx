// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Ask.tsx: the Concierge. The visitor picks what the guest asks for and
 * watches a gold bead carry it to the department that answers it.
 *
 * Why: the point of the Concierge is that nobody at reception passes a message
 * on, and that is easier to see than to read.
 *
 * Never: promise a time. How fast the towels come is the hotel's own work.
 */
'use client'

import { useState } from 'react'
import { Name } from './Name'
import { usePlace } from './place'
import frame from './frame.module.css'
import styles from './ask.module.css'

export function Ask() {
  const { title, lead, from, asks } = usePlace().words.order
  const [now, setNow] = useState(0)
  const [before, setBefore] = useState(0)
  const pick = (i: number) => {
    setBefore(now)
    setNow(i)
  }
  const chosen = asks[now]
  const last = asks[before]
  if (!chosen || !last) return null
  return (
    <section className={styles.ask} id="concierge">
      <div className={styles.words}>
        <h2 data-r>
          {title[0]} <em>{title[1]}</em>
        </h2>
        <p className={frame.lead} data-r>
          {lead[0]} <Name /> {lead[1]}
        </p>
      </div>
      <div className={styles.play}>
        <div className={styles.photos} data-r>
          <span
            className={styles.photo}
            style={{
              backgroundImage: `url(/img/home/${last.photo}.webp)`,
              backgroundPosition: last.at,
            }}
          />
          <span
            key={now}
            className={`${styles.photo} ${styles.fresh}`}
            style={{
              backgroundImage: `url(/img/home/${chosen.photo}.webp)`,
              backgroundPosition: chosen.at,
            }}
          />
          <span className={styles.shade} />
        </div>
        <div className={styles.room} data-r>
          <p className={styles.from}>
            {from} <span>asks for</span>
          </p>
          <div className={styles.asks} role="group" aria-label="What the guest asks for">
            {asks.map(({ ask }, i) => (
              <button key={ask} type="button" aria-pressed={i === now} onClick={() => pick(i)}>
                {ask}
              </button>
            ))}
          </div>
        </div>
        <span className={styles.line} aria-hidden="true">
          <i key={now} />
        </span>
        <div className={styles.slip} aria-live="polite">
          <div key={now}>
            <p className={styles.to}>{chosen.to}</p>
            <p className={styles.what}>
              {from}: {chosen.ask.toLowerCase()}
            </p>
            <p>{chosen.then}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
