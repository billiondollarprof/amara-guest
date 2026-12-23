// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * RequestsPanel.tsx: what guests asked for from the Concierge on their TV,
 * waiting ones first, the oldest at the top, each with Done.
 *
 * Why: PLAN.md section 7: "A request from the TV lands on the dashboard for
 * staff, with a sound." The sound and the banner are in the frame
 * (_shell/RequestBanner.tsx); this is the list. Whoever brings the towels
 * marks it done. Each job ticks its own (food the kitchen, towels and
 * cleaning housekeeping, the rest the front desk); the desk ticks anything
 * (20261216130000_request_jobs.sql). An order opens ServeWindow: what the
 * guest chose, or, when it came with no dishes, call the room and take it.
 *
 * It opens at once with what the frame already knows is waiting; the rest
 * follows. Kitchen, bar and housekeeping see only their own (REVIEW B9).
 *
 * Never: show the guest's name or phone (a request names the room only);
 * stop reading new ones while the screen is open.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { isOrder, mayServe, requestLine, requestOrder, servesRequests } from '@amara/shared'
import { useWaiting } from '@/lib/requests/waiting'
import { listRequests, markDone, roomWords, type GuestRequest } from '@/lib/requests/data'
import { ServeWindow } from '@/lib/requests/ServeWindow'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './requests.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  timezone: string
  currency: string
  role: string
  // Works the desk: front desk or admin access, who tick anything.
  desk: boolean
}
const STAGE_WORDS = { new: 'New', in_progress: 'In progress', ready: 'Ready' } as const
type Filter = 'waiting' | 'done' | 'all'

function clock(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: timezone,
  }).format(new Date(iso))
}
function day(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: timezone,
  }).format(new Date(iso))
}
// "just now", "12 minutes ago", "2 hours ago".
export function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000))
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`
  const hours = Math.floor(minutes / 60)
  return `${hours} hour${hours === 1 ? '' : 's'} ago`
}

export function RequestsPanel({ db, venueId, timezone, currency, role, desk }: Props) {
  // A job that does requests sees its own; the desk and those who watch, all.
  const ownOnly = servesRequests(role) && !desk
  const frame = useWaiting()
  const [loaded, setList] = useState<GuestRequest[] | null>(null)
  const list =
    (loaded ?? frame.all)?.filter((r) => mayServe(role, desk, r.kind) || !ownOnly) ?? null
  const [problem, setProblem] = useState<string | null>(null)
  const [filter, setFilter] = useState<Filter>('waiting')
  // The one waiting for "Are you sure?" (HOTEL-OPS.md item 1).
  const [asking, setAsking] = useState<GuestRequest | null>(null)
  const [now, setNow] = useState(() => Date.now())

  // ===== 1. Load, and again every 15 seconds while the screen is open ========
  const load = useCallback(async () => {
    const answer = await listRequests(db, venueId)
    setNow(Date.now())
    if (answer.problem !== null) setProblem(answer.problem)
    else {
      setProblem(null)
      setList(answer.data)
    }
  }, [db, venueId])
  useEffect(() => {
    void Promise.resolve().then(load)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') void load()
    }, 15_000)
    return () => clearInterval(timer)
  }, [load])

  // ===== 2. Done, once =======================================================
  // Gone from the banner and the bell at once, not at the next ask.
  function ticked(id: string, at: string) {
    setList((all) => (all ?? frame.all ?? []).map((y) => (y.id === id ? { ...y, done_at: at } : y)))
    frame.finished(id)
  }
  async function done(x: GuestRequest): Promise<string | null> {
    const answer = await markDone(db, x.id)
    if (answer.problem !== null) return answer.problem
    ticked(x.id, answer.data)
    return null
  }

  if (!list && problem)
    return (
      <p className={styles.problem} role="alert">
        {problem}{' '}
        <button type="button" className={styles.link} onClick={() => void load()}>
          Try again
        </button>
      </p>
    )
  if (!list) return <p className={styles.quiet}>Loading requests…</p>

  // ===== 3. What shows =======================================================
  const ordered = requestOrder(list.map((r) => ({ ...r, askedAt: r.asked_at, doneAt: r.done_at })))
  const waiting = ordered.filter((r) => !r.done_at).length
  const shown = ordered.filter((r) =>
    filter === 'waiting' ? !r.done_at : filter === 'done' ? !!r.done_at : true,
  )
  const filters: [Filter, string][] = [
    ['waiting', `Waiting (${waiting})`],
    ['done', `Done (${list.length - waiting})`],
    ['all', `All (${list.length})`],
  ]

  return (
    <section className={styles.panel} aria-label="Requests">
      <div className={styles.choices} role="group" aria-label="Show">
        {filters.map(([f, words]) => (
          <button
            key={f}
            type="button"
            className={`${styles.choice} ${filter === f ? styles.choiceOn : ''}`}
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
          >
            {words}
          </button>
        ))}
      </div>

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}

      {list.length === 0 ? (
        <p className={styles.quiet}>
          No requests yet. Guests ask on their room&rsquo;s TV or ring you, and each one lands here
          with a sound.
        </p>
      ) : shown.length === 0 ? (
        <p className={styles.quiet}>
          {filter === 'waiting' ? 'Nothing is waiting. Well done.' : 'None here.'}
        </p>
      ) : (
        <ul className={own.list}>
          {shown.map((r) => (
            <li key={r.id} className={`${own.card} ${r.done_at ? '' : own.waiting}`}>
              <div className={own.body}>
                <p className={own.top}>
                  <strong className={own.room}>{roomWords(r.room)}</strong>
                  <span className={own.what}>{requestLine(r.kind, r.choice, r.items)}</span>
                </p>
                <p className={own.meta}>
                  {r.done_at || !isOrder(r.kind)
                    ? ''
                    : r.items?.length
                      ? `${STAGE_WORDS[r.stage ?? 'new']} · `
                      : 'Call the room · '}
                  {r.done_at
                    ? `Asked ${day(r.asked_at, timezone)} ${clock(r.asked_at, timezone)} · Done ${clock(r.done_at, timezone)}`
                    : `Asked ${clock(r.asked_at, timezone)} · `}
                  {!r.done_at && <span className={own.ago}>{ago(r.asked_at, now)}</span>}
                </p>
              </div>
              {!r.done_at && mayServe(role, desk, r.kind) && (
                <button
                  type="button"
                  className={own.done}
                  aria-label={`${isOrder(r.kind) ? 'Open' : 'Done'}: ${roomWords(r.room)}, ${requestLine(r.kind, r.choice, r.items)}`}
                  onClick={() => setAsking(r)}
                >
                  {isOrder(r.kind) ? 'Open' : 'Done'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {asking && isOrder(asking.kind) && (
        <ServeWindow
          db={db}
          venueId={venueId}
          currency={currency}
          request={asking}
          onChanged={() => {
            void load()
            void frame.reload()
          }}
          onDone={(at) => {
            ticked(asking.id, at)
            setAsking(null)
          }}
          onCancel={() => setAsking(null)}
        />
      )}
      {asking && !isOrder(asking.kind) && (
        <ConfirmWindow
          title={`${requestLine(asking.kind, asking.choice, asking.items)}: done?`}
          why={`${roomWords(asking.room)}. It moves to Done with your name. This cannot be undone.`}
          action="Mark done"
          doing="Marking…"
          run={() => done(asking)}
          onDone={() => setAsking(null)}
          onCancel={() => setAsking(null)}
        />
      )}
    </section>
  )
}
