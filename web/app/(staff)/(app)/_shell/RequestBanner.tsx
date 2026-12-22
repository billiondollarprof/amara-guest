// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/RequestBanner.tsx: on every screen, the red banner under the top
 * bar while requests wait for this person: how many, the newest one, and
 * Open, which goes straight to Requests. A new one chimes, two soft notes.
 *
 * Why: Anthony, 2026-12-21 (REVIEW B1, B2, I6): it must look urgent, red and
 * white, on every screen, above any other banner; the count goes down as
 * they are dealt with and the banner goes when none are left. The X asks
 * first, because people are waiting. It took over from two banners
 * (WaitingBanner on Home, RequestAlert elsewhere), so there is only one.
 *
 * Removed with the X, it stays away for the requests already there and comes
 * back when a newer one arrives. The bell keeps the count all the while.
 * Admins and managers only watch (I4), so theirs does not ask them to act.
 *
 * Never: show for nothing waiting; name the guest; go on one tap; chime for
 * requests that were already waiting when the app opened.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { requestLine, servesRequests } from '@amara/shared'
import { roomWords } from '@/lib/requests/data'
import { useWaiting } from '@/lib/requests/waiting'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Icon } from '@/lib/ui/Icon'
import { chime, wakeSound } from './chime'
import styles from './bell.module.css'

// When the newest request was asked as the banner was removed; this tab only.
const KEY = 'amara-guest-banner-removed'

export function RequestBanner({ role, here }: { role: string; here: boolean }) {
  const { all, mine } = useWaiting()
  const count = mine.length
  // mine is oldest first, with orders in progress among them: find the newest.
  const newest = mine.reduce<(typeof mine)[number] | null>(
    (best, r) => (!best || r.asked_at > best.asked_at ? r : best),
    null,
  )
  const at = newest?.asked_at ?? ''
  const [asking, setAsking] = useState(false)
  const [removedAt, setRemovedAt] = useState<string>(() => {
    try {
      return sessionStorage.getItem(KEY) ?? ''
    } catch {
      return ''
    }
  })
  // The newest time known; undefined until the first answer. A time, not an
  // id: when the newest is done, the one before it is not a new request.
  const known = useRef<string | undefined>(undefined)

  // ===== 1. A request asked after the last one known: chime ================
  useEffect(() => {
    if (!all) return
    if (known.current !== undefined && at > known.current) chime()
    if (known.current === undefined || at > known.current) known.current = at
  }, [all, at])

  // ===== 2. Browsers only play sound after a tap or a key =================
  useEffect(() => {
    window.addEventListener('pointerdown', wakeSound)
    window.addEventListener('keydown', wakeSound)
    return () => {
      window.removeEventListener('pointerdown', wakeSound)
      window.removeEventListener('keydown', wakeSound)
    }
  }, [])

  // ===== 3. The banner =====================================================
  // On Requests itself the list is already there.
  if (!newest || here || at <= removedAt) return null
  const things = count === 1 ? 'request' : 'requests'
  return (
    <>
      <div className={styles.banner} role="status">
        <div className={styles.bannerWords}>
          <p>
            {servesRequests(role)
              ? `You have ${count} ${things} waiting for your action.`
              : `${count} ${things} waiting for your team.`}
          </p>
          <p className={styles.bannerNewest}>
            {roomWords(newest.room)}: {requestLine(newest.kind, newest.choice, newest.items)}
          </p>
        </div>
        <Link href="/requests/" className={styles.bannerGo}>
          Open
        </Link>
        <button
          type="button"
          className={styles.bannerX}
          aria-label="Remove this banner"
          onClick={() => setAsking(true)}
        >
          <Icon name="x" size={18} />
        </button>
      </div>
      {asking && (
        <ConfirmWindow
          title={count === 1 ? 'A guest is waiting' : `${count} guests are waiting`}
          why="Attend to them, or remove this banner? The bell keeps the count."
          action="Remove the banner"
          run={async () => null}
          onDone={() => {
            try {
              sessionStorage.setItem(KEY, at)
            } catch {
              // The banner is simply gone for this visit.
            }
            setRemovedAt(at)
            setAsking(false)
          }}
          onCancel={() => setAsking(false)}
        />
      )}
    </>
  )
}
