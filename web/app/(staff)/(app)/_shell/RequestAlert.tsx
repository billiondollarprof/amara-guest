// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/RequestAlert.tsx: a new request from a guest's TV, on whatever
 * screen staff are on: a soft two-note chime and a banner under the top
 * bar ("Room 501: Fresh towels"), with Open Requests (BUILD 4.2).
 *
 * Why: PLAN.md section 7: "A request from the TV lands on the dashboard
 * for staff, with a sound." It asks every 20 seconds while the app is on
 * screen, and at once when staff come back to it. The chime is made in the
 * browser (no sound file); a browser keeps it quiet until staff have
 * tapped something, which they always have by then.
 *
 * Never: sound for requests that were already waiting when the app opened
 * (the Requests screen shows those); name the guest; ask while the app is
 * hidden.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requestLine } from '@amara/shared'
import { newestWaiting, roomWords, type GuestRequest } from '@/lib/requests/data'
import styles from './shell.module.css'

let sound: AudioContext | null = null
function wakeSound() {
  try {
    sound ??= new AudioContext()
    if (sound.state === 'suspended') void sound.resume()
  } catch {
    sound = null
  }
}
// Two soft notes, rising: noticed across a front desk, never alarming.
function chime() {
  try {
    if (!sound || sound.state !== 'running') return
    ;[660, 880].forEach((pitch, i) => {
      const start = sound!.currentTime + 0.02 + i * 0.16
      const tone = sound!.createOscillator()
      const volume = sound!.createGain()
      tone.type = 'sine'
      tone.frequency.setValueAtTime(pitch, start)
      volume.gain.setValueAtTime(0, start)
      volume.gain.linearRampToValueAtTime(0.14, start + 0.015)
      volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.5)
      tone.connect(volume).connect(sound!.destination)
      tone.start(start)
      tone.stop(start + 0.55)
    })
  } catch {
    // No sound on this device: the banner still shows.
  }
}

type Props = { db: SupabaseClient; venueId: string }

export function RequestAlert({ db, venueId }: Props) {
  const [fresh, setFresh] = useState<{ request: GuestRequest; waiting: number } | null>(null)
  // The newest waiting request already known; undefined until the first ask.
  const known = useRef<string | null | undefined>(undefined)

  useEffect(() => {
    let stopped = false
    known.current = undefined
    const run = async () => {
      if (document.visibilityState !== 'visible') return
      const now = await newestWaiting(db, venueId)
      if (stopped || !now) return
      const id = now.newest?.id ?? null
      if (known.current !== undefined && id && id !== known.current) {
        setFresh({ request: now.newest!, waiting: now.waiting })
        chime()
      }
      known.current = id
    }
    void run()
    const timer = setInterval(() => void run(), 20_000)
    const back = () => void run()
    document.addEventListener('visibilitychange', back)
    window.addEventListener('pointerdown', wakeSound)
    window.addEventListener('keydown', wakeSound)
    return () => {
      stopped = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('pointerdown', wakeSound)
      window.removeEventListener('keydown', wakeSound)
    }
  }, [db, venueId])

  if (!fresh) return null
  const { request, waiting } = fresh
  return (
    <div className={styles.alert} role="alert">
      <p className={styles.alertWords}>
        <strong>{roomWords(request.room)}</strong>{' '}
        {requestLine(request.kind, request.choice, request.items)}
        {waiting > 1 && <span className={styles.alertMore}> · {waiting} waiting</span>}
      </p>
      <Link href="/requests/" className={styles.alertOpen} onClick={() => setFresh(null)}>
        Open Requests
      </Link>
      <button
        type="button"
        className={styles.alertClose}
        aria-label="Close"
        onClick={() => setFresh(null)}
      >
        ×
      </button>
    </div>
  )
}
