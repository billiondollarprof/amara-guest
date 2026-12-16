// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/RequestsCard.tsx: "Requests for you" on Home. What guests asked for
 * from their room's TV, waiting, for this person's job only: food for the
 * kitchen, towels and cleaning for housekeeping, the rest for the front
 * desk, everything for the front desk and admin access. Hidden when there
 * is nothing waiting.
 *
 * Why: Anthony, 2026-12-16: "The request lands on the Home screen of the
 * job it belongs to, and whoever is on picks it up and ticks it done, so a
 * request cannot be ignored." Rhema's shape: each job's work is a card on
 * Home (components/work/LabCard.tsx, PharmacyCard.tsx), hidden when empty.
 *
 * Room service opens ServeWindow, so the kitchen ticks what went up and it
 * lands on the guest's bill. Anything else asks "Are you sure?" first.
 *
 * Never: show the guest's name (a request names the room); show a job
 * another job's requests (the database refuses the tick as well).
 */
'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { mayServe, requestLine, requestOrder } from '@amara/shared'
import { listRequests, markDone, roomWords, type GuestRequest } from '@/lib/requests/data'
import { ServeWindow } from '@/lib/requests/ServeWindow'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Cut } from '@/lib/ui/Cut'
import { Icon } from '@/lib/ui/Icon'
import styles from './home.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  currency: string
  role: string
  desk: boolean
}

const SHOW = 6

// "just now", "12 min ago", "2 h ago".
function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  return `${Math.floor(minutes / 60)} h ago`
}

export function RequestsCard({ db, venueId, currency, role, desk }: Props) {
  const [list, setList] = useState<GuestRequest[] | null>(null)
  const [open, setOpen] = useState<GuestRequest | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // ===== 1. Load, and again every 15 seconds while Home is open ============
  const load = useCallback(async () => {
    const answer = await listRequests(db, venueId)
    setNow(Date.now())
    if (answer.problem === null) setList(answer.data)
  }, [db, venueId])
  useEffect(() => {
    void Promise.resolve().then(load)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 15_000)
    return () => clearInterval(timer)
  }, [load])

  // ===== 2. Mine, waiting, the oldest first ================================
  const mine = requestOrder(
    (list ?? [])
      .filter((r) => !r.done_at && mayServe(role, desk, r.kind))
      .map((r) => ({ ...r, askedAt: r.asked_at, doneAt: r.done_at })),
  )
  if (mine.length === 0 && !open) return null

  const finished = (id: string, at: string) => {
    setList((all) => (all ?? []).map((r) => (r.id === id ? { ...r, done_at: at } : r)))
    setOpen(null)
  }

  return (
    <section className={`${styles.card} ${styles.requests}`} aria-labelledby="for-you">
      <div className={styles.cardHead}>
        <h2 id="for-you" className={styles.cardTitle}>
          Requests for you ({mine.length})
        </h2>
        <Link href="/requests/" className={styles.more}>
          See all <Icon name="arrow" size={16} />
        </Link>
      </div>
      <ul className={styles.rows}>
        {mine.slice(0, SHOW).map((r) => (
          <li key={r.id} className={styles.row}>
            <span className={styles.roomPill}>{r.room?.number ?? '?'}</span>
            <span className={styles.rowMain}>
              <Cut className={styles.rowName}>{requestLine(r.kind, r.choice, r.items)}</Cut>
              <span className={styles.rowMeta}>{ago(r.asked_at, now)}</span>
            </span>
            <button
              type="button"
              className={styles.doneButton}
              aria-label={`Done: ${roomWords(r.room)}, ${requestLine(r.kind, r.choice, r.items)}`}
              onClick={() => setOpen(r)}
            >
              {r.kind === 'room_service' ? 'Sent' : 'Done'}
            </button>
          </li>
        ))}
      </ul>
      {mine.length > SHOW && (
        <p className={styles.rowMeta}>and {mine.length - SHOW} more under See all</p>
      )}

      {open && open.kind === 'room_service' && (
        <ServeWindow
          db={db}
          venueId={venueId}
          currency={currency}
          request={open}
          onDone={(at) => finished(open.id, at)}
          onCancel={() => setOpen(null)}
        />
      )}
      {open && open.kind !== 'room_service' && (
        <ConfirmWindow
          title={`${requestLine(open.kind, open.choice, open.items)}: done?`}
          why={`${roomWords(open.room)}. It moves to Done with your name.`}
          action="Mark done"
          doing="Marking…"
          run={async () => {
            const answer = await markDone(db, open.id)
            if (answer.problem !== null) return answer.problem
            finished(open.id, answer.data)
            return null
          }}
          onDone={() => setOpen(null)}
          onCancel={() => setOpen(null)}
        />
      )}
    </section>
  )
}
