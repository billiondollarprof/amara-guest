// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Keep.tsx: privacy and security. The double ring of the mark closes
 * around the lock as the visitor scrolls.
 *
 * Every line is how the system works today: one place's rows are out of reach
 * of another's (RLS, tested for every table), sign in by emailed code, a PIN
 * on the device that locks after 15 minutes, and menus by job.
 *
 * Never: name a certificate we do not hold, or promise that nothing can ever
 * go wrong.
 */
'use client'

import { useScene } from './motion'
import { usePlace } from './place'
import type { Words } from './words'
import frame from './frame.module.css'
import styles from './keep.module.css'

const kept = (words: Words) => [
  ['Your records are yours alone', words.apart],
  [
    'No passwords to lose',
    'Staff sign in with a code sent to their email, then a PIN on their own device.',
  ],
  ['Each job has its own keys', words.keys],
  ['It locks itself', 'A phone left on the counter asks for the PIN again after 15 minutes.'],
]

export function Keep() {
  const { words } = usePlace()
  const ref = useScene<HTMLDivElement>(0.15)
  return (
    <section className={styles.keep} id="privacy">
      <div ref={ref} className={styles.in}>
        <svg className={styles.ring} viewBox="0 0 400 400" aria-hidden="true">
          <defs>
            <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fbe9b2" />
              <stop offset=".45" stopColor="#c9a84c" />
              <stop offset="1" stopColor="#76571a" />
            </linearGradient>
            <radialGradient id="stone" cx=".4" cy=".3">
              <stop offset="0" stopColor="#1f6e52" />
              <stop offset="1" stopColor="#062219" />
            </radialGradient>
          </defs>
          <circle className={styles.stone} cx="200" cy="200" r="150" fill="url(#stone)" />
          <circle className={styles.outer} cx="200" cy="200" r="188" pathLength="100" />
          <circle className={styles.inner} cx="200" cy="200" r="168" pathLength="100" />
          <g className={styles.lock} fill="none" stroke="url(#gold)" strokeWidth="7">
            <path
              className={styles.hasp}
              d="M166 186v-24a34 34 0 0 1 68 0v24"
              strokeLinecap="round"
            />
            <rect x="148" y="186" width="104" height="82" rx="14" />
            <path d="M200 216v22" strokeLinecap="round" />
          </g>
        </svg>
        <div className={styles.words}>
          <h2 data-r>
            {words.safe[0]} <em>{words.safe[1]}</em>
          </h2>
          <dl>
            {kept(words).map(([what, how]) => (
              <div key={what} data-r>
                <dt>{what}</dt>
                <dd>{how}</dd>
              </div>
            ))}
          </dl>
          <p className={frame.lead} data-r>
            Want your own private copy, on your own account? <a href="#contact">Ask us</a>.
          </p>
        </div>
      </div>
    </section>
  )
}
