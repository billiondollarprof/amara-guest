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
  const { words, typed, setTyped, known } = usePlace()
  const [change, setChange] = useState(false)
  const asked = known && !change && !!typed.trim()
  return (
    <div className={styles.try} id="welcome">
      <div className={styles.tryIn}>
        <h2 style={{ '--chars': words.put.length + 15 } as CSSProperties}>
          {asked ? (
            <>
              {words.next[0]} <em>{words.next[1]}</em>
            </>
          ) : (
            <>
              Now put <em>{words.put}</em> on it.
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
            <span>{words.fieldName}</span>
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
        <div className={styles.stays} role="group" aria-label={words.turnsAsk}>
          {words.turns.map(([turn, more], i) => (
            <button
              key={turn}
              type="button"
              aria-pressed={visit === i + 1}
              onClick={() => {
                setVisit(i + 1)
                cheer()
              }}
            >
              {turn}
              {more && <span> {more}</span>}
            </button>
          ))}
        </div>
        <p className={styles.told} aria-live="polite">
          <b>{words.toldName}</b> {words.turns[visit - 1]?.[2]}
        </p>
      </div>
    </div>
  )
}
