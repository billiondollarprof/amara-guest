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
 * The list comes from the frame, so the bell, the banner and this card
 * always agree.
 *
 * Never: show the guest's name (a request names the room); show a job
 * another job's requests (the database refuses the tick as well).
 */
'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isOrder, requestLine } from '@amara/shared'
import { markDone, roomWords, type GuestRequest } from '@/lib/requests/data'
import { useWaiting } from '@/lib/requests/waiting'
import { ServeWindow } from '@/lib/requests/ServeWindow'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Cut } from '@/lib/ui/Cut'
import { Icon } from '@/lib/ui/Icon'
import styles from './home.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  currency: string
}

const STAGE_WORDS = { new: 'New', in_progress: 'In progress', ready: 'Ready' } as const
const SHOW = 6

// "just now", "12 min ago", "2 h ago".
function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  return `${Math.floor(minutes / 60)} h ago`
}

export function RequestsCard({ db, venueId, currency }: Props) {
  // The frame asks for the waiting requests every 15 seconds; these are
  // the ones for this person's job, the oldest first (lib/requests/waiting.tsx).
  const { mine, finished: gone } = useWaiting()
  const [open, setOpen] = useState<GuestRequest | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // ===== 1. Keep "12 min ago" true ==========================================
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  // ===== 2. Nothing waiting: no card =======================================
  if (mine.length === 0 && !open) return null

  const finished = (id: string) => {
    gone(id)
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
              <span className={styles.rowMeta}>
                {r.items?.length ? `${STAGE_WORDS[r.stage ?? 'new']} · ` : ''}
                {ago(r.asked_at, now)}
              </span>
            </span>
            <button
              type="button"
              className={styles.doneButton}
              aria-label={`Done: ${roomWords(r.room)}, ${requestLine(r.kind, r.choice, r.items)}`}
              onClick={() => setOpen(r)}
            >
              {isOrder(r.kind) ? (r.items?.length ? 'Open' : 'Sent') : 'Done'}
            </button>
          </li>
        ))}
      </ul>
      {mine.length > SHOW && (
        <p className={styles.rowMeta}>and {mine.length - SHOW} more under See all</p>
      )}

      {open && isOrder(open.kind) && (
        <ServeWindow
          db={db}
          venueId={venueId}
          currency={currency}
          request={open}
          onDone={() => finished(open.id)}
          onCancel={() => setOpen(null)}
        />
      )}
      {open && !isOrder(open.kind) && (
        <ConfirmWindow
          title={`${requestLine(open.kind, open.choice, open.items)}: done?`}
          why={`${roomWords(open.room)}. It moves to Done with your name.`}
          action="Mark done"
          doing="Marking…"
          run={async () => {
            const answer = await markDone(db, open.id)
            if (answer.problem !== null) return answer.problem
            finished(open.id)
            return null
          }}
          onDone={() => setOpen(null)}
          onCancel={() => setOpen(null)}
        />
      )}
    </section>
  )
}
