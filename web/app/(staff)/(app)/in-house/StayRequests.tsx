// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * StayRequests.tsx: in a guest's window, what they asked for from their
 * room's TV during this stay, waiting or done, newest first. The food the
 * kitchen sent is on the bill above; this is the list of asks.
 *
 * Why: Anthony, 2026-12-16 (HOTEL-OPS.md item 3): "A guest's window in In
 * house shows everything: requests, orders, payments." Rhema's patient page
 * shows that patient's work the same way.
 *
 * Never: tick a request here (that is the job's own, on Home and Requests);
 * show another stay's requests.
 */
'use client'

import { useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requestLine } from '@amara/shared'
import { listStayRequests, type GuestRequest } from '@/lib/requests/data'
import { Cut } from '@/lib/ui/Cut'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

type Props = { db: SupabaseClient; stayId: string; timezone: string }

export function StayRequests({ db, stayId, timezone }: Props) {
  const [list, setList] = useState<GuestRequest[] | null>(null)
  useEffect(() => {
    void listStayRequests(db, stayId).then((answer) => {
      if (answer.problem === null) setList(answer.data)
    })
  }, [db, stayId])

  if (!list || list.length === 0) return null
  const at = (iso: string) =>
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: timezone,
    }).format(new Date(iso))

  return (
    <>
      <h3 className={styles.subTitle}>Requests from the TV</h3>
      <ul className={own.payments} aria-label="Requests from the TV">
        {list.map((r) => (
          <li key={r.id}>
            <Cut className={own.one}>
              {requestLine(r.kind, r.choice, r.items)} · {at(r.asked_at)}
            </Cut>
            <span className={r.done_at ? own.paid : own.owes}>
              {r.done_at ? 'Done' : 'Waiting'}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}
