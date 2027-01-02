// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Listen.tsx: the AI. Three private notes from guests, scattered, slide
 * together under the scroll and become one line an owner can act on.
 *
 * The notes are made up, and the page says so. The AI writes the words; the
 * counting is ours (docs/product/AI.md).
 *
 * Never: show an invented result, or call these reviews.
 */
'use client'

import { useScene } from './motion'
import { Name } from './Name'
import frame from './frame.module.css'
import styles from './listen.module.css'

const NOTES = [
  'Lovely room. The shower ran cold.',
  'We would come again. Please fix the hot water.',
  'Wonderful breakfast. No hot water on Tuesday.',
] as const

export function Listen() {
  const ref = useScene<HTMLDivElement>(0.16)
  return (
    <section className={styles.listen} id="ai">
      <div className={styles.words}>
        <h2 data-r>
          AI that hears what guests <em>never say at the desk.</em>
        </h2>
        <p className={frame.lead} data-r>
          Private Opinions lets a guest tell you quietly, before they leave. The AI in <Name />{' '}
          answers them kindly, tells you what keeps coming up, and passes on what needs a person.
        </p>
      </div>
      <div ref={ref} className={styles.desk}>
        {NOTES.map((note, i) => (
          <p key={note} className={styles.note} data-n={i}>
            {note}
          </p>
        ))}
        <div className={styles.answer}>
          <p className={styles.by}>
            <i aria-hidden="true" /> <Name /> AI
          </p>
          <p className={styles.found}>Three guests mentioned the hot water this week.</p>
          <p className={styles.keep}>
            An example. We never give the AI a guest&apos;s name, phone number, room or bill from
            your records.
          </p>
        </div>
      </div>
    </section>
  )
}
