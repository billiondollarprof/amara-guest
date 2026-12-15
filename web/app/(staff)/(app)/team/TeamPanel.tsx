// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/TeamPanel.tsx: Team, in two tabs, the Rhema way (OPEN.md 45):
 * Staff (who works here, StaffTab) and Invite (the form and the
 * Invitations list). Someone without admin access sees Staff, and the
 * invitations underneath, and changes nothing.
 *
 * Why: Anthony, 2026-12-15: "the invite should be done the Rhema way."
 * Rhema's Admin has the tabs Staff and Invite (web/app/admin), studied.
 * The tab is kept in the address (#invite), so a refresh stays on it.
 *
 * Never: show this to a job that does not see everything (page.tsx sends
 * them Home, and the database refuses the list).
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { mayInviteOwner, type Job } from '@amara/shared'
import { inviteState, listInvites, listTeam, type Invite, type Member } from '@/lib/venues/team'
import type { Venue } from '@/lib/venues/data'
import { InviteForm } from './InviteForm'
import { Invitations } from './Invitations'
import { StaffTab } from './StaffTab'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'

type Props = {
  db: SupabaseClient
  venue: Venue
  myJob: Job
  canEdit: boolean
}

type Tab = 'staff' | 'invite'

export function TeamPanel({ db, venue, myJob, canEdit }: Props) {
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [loaded, setLoaded] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('staff')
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

  // ===== 2. The tab, kept in the address ====================================
  useEffect(() => {
    if (canEdit && location.hash === '#invite') void Promise.resolve().then(() => setTab('invite'))
  }, [canEdit])

  function choose(next: Tab) {
    setTab(next)
    setInvited(null)
    history.replaceState(null, '', next === 'invite' ? '#invite' : location.pathname)
  }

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

  const waiting = invites.filter((i) => inviteState(i) === 'waiting').length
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
      {canEdit && (
        <div className={own.tabs} role="tablist" aria-label="Team">
          <button
            type="button"
            role="tab"
            id="tab-staff"
            aria-selected={tab === 'staff'}
            aria-controls="panel-team"
            className={`${own.tab} ${tab === 'staff' ? own.tabOn : ''}`}
            onClick={() => choose('staff')}
          >
            Staff
          </button>
          <button
            type="button"
            role="tab"
            id="tab-invite"
            aria-selected={tab === 'invite'}
            aria-controls="panel-team"
            className={`${own.tab} ${tab === 'invite' ? own.tabOn : ''}`}
            onClick={() => choose('invite')}
          >
            Invite{waiting > 0 ? ` (${waiting})` : ''}
          </button>
        </div>
      )}

      <div
        id="panel-team"
        role={canEdit ? 'tabpanel' : undefined}
        aria-labelledby={canEdit ? `tab-${tab}` : undefined}
      >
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
                  {invited} is invited. Use Copy link in Invitations to send it to them on WhatsApp
                  or by email.
                </p>
              )}
              <InviteForm
                db={db}
                venueId={venue.id}
                myJob={myJob}
                members={members}
                ownerOpen={mayInviteOwner(
                  canEdit,
                  members,
                  invites.filter((i) => inviteState(i) === 'waiting'),
                )}
                day={day}
                onInvited={(email) => {
                  void load().then(() => setInvited(email))
                }}
              />
            </div>
            {invitations}
          </div>
        )}
      </div>
    </>
  )
}
