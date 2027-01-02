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
import frame from './frame.module.css'
import styles from './ask.module.css'

const ASKS = [
  {
    ask: 'Two more towels',
    to: 'Housekeeping',
    then: 'The housekeeper has it on their phone. Nobody had to ring reception.',
    photo: 'towels',
    at: '68% 50%',
  },
  {
    ask: 'Dinner in the room',
    to: 'Kitchen',
    then: 'The kitchen has the order. Once it is served, it is on the bill of room 204.',
    photo: 'kitchen',
    at: '50% 32%',
  },
  {
    ask: 'A whisky',
    to: 'Bar',
    then: 'The bar sees the room and the order, and it goes on the same bill.',
    photo: 'bar',
    at: '50% 30%',
  },
  {
    ask: 'A taxi in 30 minutes',
    to: 'Front desk',
    then: 'The front desk books it and marks it done. The guest sees that on the TV.',
    photo: 'desk',
    at: '40% 26%',
  },
] as const

export function Ask() {
  const [now, setNow] = useState(0)
  const [before, setBefore] = useState(0)
  const pick = (i: number) => {
    setBefore(now)
    setNow(i)
  }
  const chosen = ASKS[now]
  const last = ASKS[before]
  if (!chosen || !last) return null
  return (
    <section className={styles.ask} id="concierge">
      <div className={styles.words}>
        <h2 data-r>
          They ask the TV. <em>Your team moves.</em>
        </h2>
        <p className={frame.lead} data-r>
          With the <Name /> Concierge, a guest asks from the TV or from their own phone, and the
          request goes straight to the department that answers it.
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
            Room 204 <span>asks for</span>
          </p>
          <div className={styles.asks} role="group" aria-label="What the guest asks for">
            {ASKS.map(({ ask }, i) => (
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
            <p className={styles.what}>Room 204: {chosen.ask.toLowerCase()}</p>
            <p>{chosen.then}</p>
          </div>
        </div>
      </div>
    </section>
  )
}
