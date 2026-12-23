// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/TeamPanel.tsx: the team and its invitations, loaded once for both of
 * Admin's first two tabs: Staff (StaffTab) and Invite (the form and the
 * Invitations list). Someone who sees everything without admin access has it
 * on the Team page: Staff, the invitations underneath, and changes nothing.
 *
 * Why: Anthony, 2026-12-15 and 2026-12-23: the invite the Rhema way, inside
 * one Admin (Rhema web/app/admin, studied).
 *
 * Never: show this to a job that does not see everything (the pages send
 * them Home, and the database refuses the list).
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { listInvites, listTeam, type Invite, type Member } from '@/lib/venues/team'
import { useVenue } from '@/lib/venues/context'
import type { Venue } from '@/lib/venues/data'
import { InviteForm } from './InviteForm'
import { Invitations } from './Invitations'
import { StaffTab } from './StaffTab'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'

export type TeamTab = 'staff' | 'invite'

type Props = { db: SupabaseClient; venue: Venue; tab: TeamTab }

export function TeamPanel({ db, venue, tab }: Props) {
  const { role: myJob, canEdit } = useVenue()
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [invited, setInvited] = useState<string | null>(null)

  // ===== 1. Load the team and the invitations ===============================
  const load = useCallback(async () => {
    const [m, i] = await Promise.all([listTeam(db, venue.id), listInvites(db, venue.id)])
    const wrong = m.problem ?? i.problem
    if (wrong) return setProblem(wrong)
    setProblem(null)
    setMembers(m.data ?? [])
    setInvites(i.data ?? [])
    setLoaded(true)
  }, [db, venue.id])

  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  const day = (iso: string) =>
    new Date(iso).toLocaleDateString('en-GB', {
      timeZone: venue.timezone,
      day: 'numeric',
      month: 'short',
    })

  if (problem && !loaded)
    return (
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    )
  if (!loaded) return <p className={styles.quiet}>Loading the team…</p>

  const invitations = (
    <Invitations
      db={db}
      venueId={venue.id}
      venueName={venue.name}
      myJob={myJob}
      canEdit={canEdit}
      invites={invites}
      reload={load}
    />
  )

  return (
    <>
      {tab === 'staff' || !canEdit ? (
        <>
          <StaffTab
            db={db}
            venue={venue}
            myJob={myJob}
            canEdit={canEdit}
            members={members}
            day={day}
            reload={load}
          />
          {!canEdit && invites.length > 0 && invitations}
        </>
      ) : (
        <div className={own.split}>
          <div>
            {invited && (
              <p className={`${styles.saved} ${own.invited}`} role="status">
                {invited} is invited. Use Copy link in Invitations to send it to them on WhatsApp or
                by email.
              </p>
            )}
            <InviteForm
              db={db}
              venueId={venue.id}
              myJob={myJob}
              members={members}
              day={day}
              onInvited={(email) => {
                void load().then(() => setInvited(email))
              }}
            />
          </div>
          {invitations}
        </div>
      )}
    </>
  )
}
