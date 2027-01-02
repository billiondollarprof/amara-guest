// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Try.tsx: the words under the TV. The visitor types the name of their
 * hotel, and it is on the screen they have just walked up to. If they gave it
 * when they checked in, it is not asked again: they see it, and can change it.
 *
 * Why: nobody else in the trade lets a hotelier see their own hotel in the
 * product (Mews, Cloudbeds, Canary, Duve, Hoteza and Nonius, looked at
 * 2027-01-02). This is the one thing to remember.
 */
'use client'

import { useState, type CSSProperties, type RefObject } from 'react'
import { wide } from './motion'
import { NAME_LIMIT, usePlace } from './place'
import styles from './try.module.css'

const STAYS = [
  [1, 'First'],
  [2, 'Second'],
  [3, 'Third'],
] as const

const TOLD: Record<number, string> = {
  1: 'They have just checked in. Their name is on the screen before they unpack.',
  2: 'They are back, and the TV says welcome back.',
  3: 'From the third stay they are on your Gold List, and the TV welcomes them home.',
}

export function Try({
  whole,
  visit,
  setVisit,
  cheer,
}: {
  whole: RefObject<HTMLElement | null>
  visit: number
  setVisit: (visit: number) => void
  cheer: () => void
}) {
  const { typed, setTyped, known } = usePlace()
  const [change, setChange] = useState(false)
  const asked = known && !change && !!typed.trim()
  return (
    <div className={styles.try} id="welcome">
      <div className={styles.tryIn}>
        <h2>
          {asked ? (
            <>
              Now see them <em>come back.</em>
            </>
          ) : (
            <>
              Now put <em>your hotel</em> on it.
            </>
          )}
        </h2>
        {asked ? (
          <p className={styles.given}>
            <b style={{ '--long': Math.max(typed.length, 12) } as CSSProperties}>{typed}</b>
            <button type="button" onClick={() => setChange(true)}>
              Change
            </button>
          </p>
        ) : (
          <label
            className={styles.field}
            style={{ '--long': Math.max(typed.length, 12) } as CSSProperties}
          >
            <span>The name of your hotel</span>
            <input
              value={typed}
              maxLength={NAME_LIMIT}
              placeholder="Type it here"
              autoFocus={change}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="done"
              onChange={(e) => setTyped(e.target.value)}
              onFocus={() => {
                // On a phone the keyboard takes half the screen: the TV goes
                // to the top, so they see the name as they type it.
                const w = whole.current
                if (!w || wide()) return
                const down = w.getBoundingClientRect().top + scrollY + innerHeight * 0.62
                setTimeout(() => scrollTo({ top: down }), 320)
              }}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return
                e.currentTarget.blur()
                cheer()
              }}
            />
          </label>
        )}
        <div className={styles.stays} role="group" aria-label="Which stay is it?">
          {STAYS.map(([n, words]) => (
            <button
              key={n}
              type="button"
              aria-pressed={visit === n}
              onClick={() => {
                setVisit(n)
                cheer()
              }}
            >
              {words}
              <span> stay</span>
            </button>
          ))}
        </div>
        <p className={styles.told} aria-live="polite">
          <b>Signature Welcome.</b> {TOLD[visit]}
        </p>
      </div>
    </div>
  )
}
