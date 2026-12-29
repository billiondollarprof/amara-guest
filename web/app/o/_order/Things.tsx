// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/_order/Things.tsx: everything that is not a menu, on the guest's phone:
 * towels, a wake up call, a taxi. A tap opens the thing, and a second tap
 * asks for it: a thumb that lands on a card while scrolling sends nobody
 * to the room. Up to four choices are buttons; more are a list to pick from.
 *
 * Why: the same list as the TV's Concierge, and the same request.
 *
 * Never: ask twice for two taps; say when somebody will come.
 */
'use client'

import { useRef, useState } from 'react'
import type { ConciergeItem } from '@amara/shared'
import { stateWords, type Ask } from '../../../lib/concierge/offer'
import { Icon } from './Icon'
import type { Sent } from './talk'
import styles from './order.module.css'

const MOST_BUTTONS = 4

export function Things({
  things,
  asks,
  onAsk,
}: {
  things: ConciergeItem[]
  asks: Ask[]
  onAsk: (kind: string, choice: string | null) => Promise<Sent>
}) {
  const [open, setOpen] = useState<string | null>(null)
  // The time picked from a long list; the wake up call opens on 7 am.
  const [picked, setPicked] = useState('07:00')
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<(Sent & { kind: string }) | null>(null)
  const inFlight = useRef(false)

  const ask = async (kind: string, choice: string | null) => {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(kind)
    setNote(null)
    const sent = await onAsk(kind, choice)
    inFlight.current = false
    setBusy(null)
    setNote({ ...sent, kind })
    if (sent.ok) setOpen(null)
  }

  return (
    <>
      <h1 className={styles.title}>Ask for something</h1>
      <ul className={styles.things}>
        {things.map((item) => {
          const state = stateWords(asks, item.kind)
          const isOpen = open === item.kind
          return (
            <li key={item.kind}>
              <button
                type="button"
                className={styles.card}
                aria-expanded={isOpen}
                disabled={busy !== null}
                onClick={() => {
                  setNote(null)
                  setOpen(isOpen ? null : item.kind)
                }}
              >
                <Icon name={item.kind} />
                <span className={styles.words}>
                  <span className={styles.name}>{item.title}</span>
                  <span className={state ? styles.state : styles.line}>
                    {busy === item.kind ? 'Sending' : (state ?? item.line)}
                  </span>
                </span>
                <span className={`${styles.go} ${isOpen ? styles.down : ''}`} aria-hidden="true">
                  ›
                </span>
              </button>
              {isOpen && (
                <div className={styles.under} role="group" aria-label={item.ask ?? item.title}>
                  {item.ask && <p className={styles.ask}>{item.ask}</p>}
                  {item.choices && item.choices.length <= MOST_BUTTONS ? (
                    item.choices.map(([value, words]) => (
                      <button
                        key={value}
                        type="button"
                        className={styles.time}
                        disabled={busy !== null}
                        onClick={() => void ask(item.kind, value)}
                      >
                        {words}
                      </button>
                    ))
                  ) : (
                    <>
                      {item.choices && (
                        <select
                          className={styles.pick}
                          aria-label={item.ask}
                          value={picked}
                          onChange={(e) => setPicked(e.target.value)}
                        >
                          {item.choices.map(([value, words]) => (
                            <option key={value} value={value}>
                              {words}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        className={styles.yes}
                        disabled={busy !== null}
                        onClick={() => void ask(item.kind, item.choices ? picked : null)}
                      >
                        {busy === item.kind ? 'Sending' : 'Send request'}
                      </button>
                    </>
                  )}
                </div>
              )}
              {note?.kind === item.kind && (
                <p className={note.ok ? styles.good : styles.sorry} role="status">
                  {note.words}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}
