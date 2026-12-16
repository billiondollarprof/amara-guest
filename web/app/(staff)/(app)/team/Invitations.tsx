// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * team/Invitations.tsx: invitations not taken yet, from the last 30 days:
 * Waiting, Expired or Cancelled (OPEN.md 45).
 *
 * Why: Rhema's Invitations (web/app/admin/_parts/InviteTab.tsx, section 3),
 * studied and matched: Copy link and Cancel while waiting; Send again once
 * it has expired or been cancelled. Cancel asks first, in a floating window
 * that says what happens (Rhema's rule, 2026-12-02).
 *
 * Until Amara Guest sends its own email, Copy link is how the person gets
 * the invitation: paste it in WhatsApp or an email. The link opens sign in
 * with their email typed in; typing it by hand works the same.
 *
 * Never: show an invitation as waiting once it has run out; offer a change
 * this person may not make (mayManage; the database refuses it too).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { mayManage, positionLine, type Job } from '@amara/shared'
import {
  cancelInvite,
  daysLeft,
  invite,
  inviteLink,
  inviteState,
  nameOf,
  ticksOf,
  type Invite,
} from '@/lib/venues/team'
import { useVenue } from '@/lib/venues/context'
import styles from '@/lib/ui/panels.module.css'
import own from './team.module.css'
import { Cut } from '@/lib/ui/Cut'

type Props = {
  db: SupabaseClient
  venueId: string
  venueName: string
  myJob: Job
  canEdit: boolean
  invites: Invite[]
  reload: () => Promise<void>
}

const TAG = {
  waiting: ['Waiting', own.tagGreen],
  expired: ['Expired', own.tagRed],
  cancelled: ['Cancelled', own.tagGrey],
} as const

export function Invitations({ db, venueId, venueName, myJob, canEdit, invites, reload }: Props) {
  const { top, venue } = useVenue()
  const kind = venue.kind
  const [copied, setCopied] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState<Invite | null>(null)

  // ===== 1. Copy the link, or show it when this phone will not copy ========
  async function copy(i: Invite) {
    const text =
      `Hello ${nameOf(i)}. You are invited to join ${venueName} on AmaraGuest. ` +
      `Sign in here with ${i.email}: ${inviteLink(i.email)} . A 6 digit code comes to ` +
      `that email. Then you choose a PIN, and you are in.`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(i.id)
      setShown(null)
    } catch {
      setShown(i.id)
    }
  }

  // ===== 2. Send again: the same name, job and ticks =======================
  async function again(i: Invite) {
    setBusy(i.id)
    setProblem(null)
    const answer = await invite(db, venueId, {
      email: i.email,
      fullName: nameOf(i),
      role: i.role,
      ticks: ticksOf(i),
      title: i.title,
      areas: i.areas,
    })
    await reload()
    setBusy(null)
    if (answer.problem !== null) setProblem(answer.problem)
  }

  async function cancel(i: Invite) {
    setBusy(i.id)
    setProblem(null)
    const answer = await cancelInvite(db, i.id)
    await reload()
    setBusy(null)
    setCancelling(null)
    if (answer.problem !== null) setProblem(answer.problem)
  }

  return (
    <section className={styles.panel} aria-labelledby="invitations-title">
      <h2 id="invitations-title" className={styles.panelTitle}>
        Invitations
      </h2>
      {invites.length === 0 && <p className={styles.quiet}>No invitations waiting.</p>}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <ul className={own.lines}>
        {invites.map((i) => {
          const state = inviteState(i)
          const [words, colour] = TAG[state]
          // An owner invite: anyone with admin access (OPEN.md 46).
          const may = canEdit && (i.role === 'owner' || mayManage(myJob, canEdit, i.role, top))
          return (
            <li key={i.id} className={own.line}>
              <span className={own.main}>
                <Cut className={own.what}>{nameOf(i)}</Cut>
                <span className={own.meta}>
                  {i.email} · {positionLine(i, kind)}
                </span>
                <span className={own.meta}>
                  {state === 'waiting'
                    ? `Waits ${daysLeft(i)} more ${daysLeft(i) === 1 ? 'day' : 'days'}`
                    : state === 'expired'
                      ? 'The link no longer works. Send it again.'
                      : 'Cancelled. The link no longer works.'}
                </span>
                {shown === i.id && <span className={own.linkText}>{inviteLink(i.email)}</span>}
              </span>
              <span className={`${own.tag} ${colour}`}>{words}</span>
              {may && (
                <span className={own.buttons}>
                  {state === 'waiting' ? (
                    <>
                      <button type="button" className={own.act} onClick={() => void copy(i)}>
                        {copied === i.id ? 'Copied' : 'Copy link'}
                      </button>
                      <button
                        type="button"
                        className={`${own.act} ${own.danger}`}
                        onClick={() => setCancelling(i)}
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={own.act}
                      disabled={busy === i.id}
                      onClick={() => void again(i)}
                    >
                      Send again
                    </button>
                  )}
                </span>
              )}
            </li>
          )
        })}
      </ul>
      {copied && (
        <p className={styles.saved} role="status">
          Copied. Paste it in a WhatsApp message or an email to them.
        </p>
      )}

      {cancelling && (
        <div className={styles.backdrop} onClick={() => setCancelling(null)}>
          <div
            className={styles.window}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="cancel-title" className={styles.panelTitle}>
              Cancel the invitation for {nameOf(cancelling)}?
            </h2>
            <p className={styles.lead}>
              The link stops working, and signing in with {cancelling.email} no longer joins{' '}
              {venueName}. You can send it again later.
            </p>
            <div className={styles.windowActions}>
              <button type="button" className={styles.link} onClick={() => setCancelling(null)}>
                Keep it
              </button>
              <button
                type="button"
                className={styles.primary}
                disabled={busy === cancelling.id}
                onClick={() => void cancel(cancelling)}
              >
                Cancel invitation
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
