// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/BookingSystem.tsx: the hotel's own booking system address and key
 * (BUILD B.3). Admin access, hotels only.
 *
 * The booking system sends new, changed and cancelled bookings, check ins
 * and check outs to the address, with the key. Here an admin makes the key
 * (shown once, to copy), makes a new one, or stops it, and sees the last
 * messages and what came of each.
 *
 * Why: Anthony, 2026-12-15, BUILD B.3. Every hotel has its own key, so one
 * hotel's booking system can never act for another.
 *
 * Never: show the key again after its window closes (the database keeps
 * only its fingerprint); make or stop a key without asking first.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  eventDone,
  eventLine,
  hookAddress,
  hookState,
  makeHookKey,
  stopHookKey,
  type HookState,
} from '@/lib/venues/hooks'
import { PinWindow } from '@/lib/ui/PinWindow'
import { HookWindow } from './HookWindow'
import { Info } from '@/lib/ui/Info'
import styles from '@/lib/ui/panels.module.css'
import own from './hooks.module.css'

type Props = { db: SupabaseClient; venueId: string }

const when = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso),
  )

export function BookingSystem({ db, venueId }: Props) {
  const [state, setState] = useState<HookState | null>(null)
  const [asking, setAsking] = useState<'make' | 'stop' | null>(null)
  const [made, setMade] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  // ===== 1. The key and the last messages ===================================
  const load = useCallback(async () => {
    const answer = await hookState(db, venueId)
    if (answer.problem !== null) return setProblem(answer.problem)
    setState(answer.data)
  }, [db, venueId])
  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  // ===== 2. Make a key, or stop it, with the admin's PIN ====================
  // (HOTEL-OPS.md item 1). null when done, or what went wrong.
  async function go(pin: string): Promise<string | null> {
    setProblem(null)
    setSaved(null)
    if (asking === 'make') {
      const answer = await makeHookKey(db, venueId, pin)
      if (answer.problem !== null) return answer.problem
      setMade(answer.data)
    } else {
      const answer = await stopHookKey(db, venueId, pin)
      if (answer.problem !== null) return answer.problem
      setAsking(null)
      setSaved('Key stopped. Messages with it are now turned away.')
    }
    void load()
    return null
  }

  function close() {
    if (made) setSaved('New key made. Put it in your booking system.')
    setAsking(null)
    setMade(null)
  }

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(hookAddress())
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const key = state?.key ?? null
  return (
    <section className={styles.panel} aria-label="Booking system">
      <div className={own.head}>
        <h2 className={styles.panelTitle}>Booking system</h2>
        <Info title="The address and the key">
          <p>
            They let the booking system you already use talk to AmaraGuest. Give both to the company
            that looks after it.
          </p>
          <p>
            The address is where it sends each booking. The key is its password, so only your own
            booking system is let in.
          </p>
          <p>No booking system? Leave this alone. Check guests in here as usual.</p>
        </Info>
      </div>
      <p className={styles.quiet}>
        Your booking system can send new, changed and cancelled bookings, check ins and check outs
        here. Rooms and TVs are then ready without typing.
      </p>

      <span className={styles.label}>Address</span>
      <div className={own.copyRow}>
        <input className={styles.field} aria-label="Address" readOnly value={hookAddress()} />
        <button type="button" className={styles.choice} onClick={() => void copyAddress()}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>

      <span className={styles.label}>Key</span>
      {state === null && !problem && <p className={styles.quiet}>Loading…</p>}
      {state !== null && (
        <p className={styles.quiet}>
          {key
            ? `A key ending ${key.key_hint} is working. Made ${when(key.created_at)}. ` +
              (key.last_used_at
                ? `Last message ${when(key.last_used_at)}.`
                : 'No message with it yet.')
            : 'No key yet. Make one, then put it in your booking system with the address.'}
        </p>
      )}
      {state !== null && (
        <div className={styles.choices}>
          <button type="button" className={styles.primary} onClick={() => setAsking('make')}>
            {key ? 'Make a new key' : 'Make a key'}
          </button>
          {key && (
            <button type="button" className={styles.link} onClick={() => setAsking('stop')}>
              Stop the key
            </button>
          )}
        </div>
      )}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className={styles.saved} role="status">
          {saved}
        </p>
      )}

      {state !== null && state.events.length > 0 && (
        <>
          <h3 className={styles.subTitle}>Last messages</h3>
          <ul className={own.list}>
            {state.events.map((e) => (
              <li key={e.id} className={eventDone(e) ? '' : own.miss}>
                <span>{eventLine(e)}</span>
                <span className={styles.quiet}>{when(e.at)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      <details className={own.help}>
        <summary>For your booking system&apos;s developer</summary>
        <p className={styles.quiet}>
          Send a POST to the address, with the header Authorization: Bearer and the key, and a JSON
          body. The answer is one word in result. Sending the same message twice is safe. Send
          room_type in place of room and the hotel&apos;s first free room of that type is chosen.
        </p>
        <pre>{`{ "event": "booking", "id": "RES-88213", "name": "Ada Okafor",
  "phone": "08030000001", "room": "204",
  "arrives": "2026-12-20", "leaves": "2026-12-23" }
{ "event": "cancel", "id": "RES-88213" }
{ "event": "check_in", "id": "RES-88213" }
{ "event": "check_out", "id": "RES-88213" }`}</pre>
      </details>

      {asking && !made && (
        <PinWindow
          title={asking === 'stop' ? 'Stop the key?' : key ? 'Make a new key?' : 'Make a key?'}
          why={
            asking === 'stop'
              ? 'Your booking system can no longer send bookings here until you make a new key.'
              : key
                ? 'The key working now stops at once. Your booking system needs the new one.'
                : 'A key lets your booking system send bookings here. You see it once, to copy.'
          }
          action={asking === 'stop' ? 'Stop the key' : 'Make the key'}
          danger={asking === 'stop'}
          run={go}
          onDone={() => undefined}
          onCancel={close}
        />
      )}
      {made && <HookWindow made={made} onClose={close} />}
    </section>
  )
}
