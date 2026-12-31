// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/Shell.tsx: the frame around every staff screen once a venue is
 * set up. A deep emerald top bar with the venue's name and the menu icon
 * (MoreMenu: the places used less, lock and sign out), a side rail of the
 * main screens on a desktop, the same screens as a bar at the bottom of a
 * phone.
 *
 * Why: Rhema's layout, which staff learn in a minute: the same five places,
 * always in the same spot, each with a picture and a word (Anthony,
 * 2026-12-14: "It makes it easy for people to know where to go").
 *
 * Never: hold data for a screen. Each screen loads its own, but for the
 * requests still waiting, which the bell, the red banner and Home's button
 * all show (lib/requests/waiting.tsx).
 */
'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth/session'
import { JOB_WORDS } from '@amara/shared'
import { useVenue } from '@/lib/venues/context'
import { markHere } from '@/lib/home/greeting'
import { warm } from '@/lib/early/warm'
import { LogoMark } from '@/lib/brand/Logo'
import { Icon } from '@/lib/ui/Icon'
import { useWeakNet } from '@/lib/net'
import { WaitingProvider } from '@/lib/requests/waiting'
import { Bell } from './Bell'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { keepAppHere } from '@/lib/offline/register'
import { waitingNow } from '@/lib/offline/waiting'
import { WaitingToSend } from './WaitingToSend'
import { MoreMenu } from './MoreMenu'
import { RequestBanner } from './RequestBanner'
import { LOCK, mayOpen, navFor } from './nav'
import styles from './shell.module.css'

// ===== 0. Back (OPEN 59, Rhema's request 171b) ===============================
// Kept outside the component, because each screen may draw the shell again:
// a flag inside it would forget every move and always go Home (Rhema's own
// finding, 2026-11-10).
let lastSeenPath: string | null = null
let movedInApp = false

const clock = (at: number, zone: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(
    at,
  )

export function Shell({ children }: { children: React.ReactNode }) {
  const { lock, signOut, email, userId } = useAuth()
  const {
    db,
    venue,
    venues,
    role,
    myName,
    canEdit,
    canDesk,
    seesGuests,
    seesAll,
    canPair,
    choose,
  } = useVenue()
  const weakNet = useWeakNet()
  const path = usePathname()
  const router = useRouter()

  // Remember that a move happened inside the app, so Back knows there is a
  // page to go back to. A screen opened first (a link, a refresh) has none.
  useEffect(() => {
    if (lastSeenPath && lastSeenPath !== path) movedInApp = true
    lastSeenPath = path
  }, [path])
  const home = path === '/home/' || path === '/home'
  function goBack() {
    if (movedInApp) router.back()
    else router.push('/home/')
  }

  // In use, on any screen: the greeting on Home changes only after a while
  // away (lib/home/greeting.ts).
  useEffect(() => {
    const here = () => markHere(userId)
    here()
    window.addEventListener('pointerdown', here)
    window.addEventListener('keydown', here)
    return () => {
      window.removeEventListener('pointerdown', here)
      window.removeEventListener('keydown', here)
    }
  }, [userId])

  // Load what staff need once they are in a venue (request 30), and keep the
  // app itself on the device, so it opens with no network.
  useEffect(() => {
    void warm(db, venue, role)
  }, [db, venue, role])
  useEffect(keepAppHere, [])
  // Signing out with saves still waiting: say so first.
  const [leaving, setLeaving] = useState(0)
  function askSignOut() {
    const left = waitingNow(userId).length
    if (left) setLeaving(left)
    else void signOut()
  }
  const places = { kind: venue.kind, job: role, canEdit, canDesk, seesGuests, seesAll, canPair }
  const { bottom: items, menu: menuItems } = navFor(places)
  // A place that is not this job's goes Home (the database refuses it too).
  const allowed = mayOpen(path, places)
  useEffect(() => {
    if (!allowed) router.replace('/home/')
  }, [allowed, router])
  // A supervisor given admin access says so, so nobody has to ask.
  const jobWords = role === 'supervisor' && canEdit ? 'Supervisor, admin access' : JOB_WORDS[role]
  const initial = (email || venue.name).trim().charAt(0).toUpperCase()

  // 4 or 5 places, for every job (shared/places.ts). Lock is a button, not a
  // screen.
  const nav = (where: 'rail' | 'tabs') => (
    <nav
      className={styles[where]}
      aria-label="Screens"
      style={{ '--places': items.length } as React.CSSProperties}
    >
      {items.map((item) => {
        const here = path === item.href || path === item.href.slice(0, -1)
        const inside = (
          <>
            <Icon name={item.icon} size={where === 'rail' ? 22 : 21} />
            <span>{item.label}</span>
          </>
        )
        if (item.href === LOCK)
          return (
            <button
              key={item.href}
              type="button"
              className={styles.navItem}
              aria-label="Lock screen"
              onClick={lock}
            >
              {inside}
            </button>
          )
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`${styles.navItem} ${here ? styles.navOn : ''}`}
            aria-current={here ? 'page' : undefined}
          >
            {inside}
          </Link>
        )
      })}
    </nav>
  )

  const hotel = venue.kind === 'hotel'
  return (
    <WaitingProvider
      db={db}
      venueId={venue.id}
      role={role}
      desk={canDesk}
      on={hotel}
      key={venue.id}
    >
      <div className={styles.frame}>
        {/* ===== 1. The top bar ===== */}
        <header className={styles.bar}>
          <div className={styles.brand}>
            {/* Back, on every screen but Home: most phones and computers have
              no back button of their own (Anthony, 2026-12-16). */}
            {!home && (
              <button
                type="button"
                className={styles.back}
                onClick={goBack}
                aria-label="Back"
                title="Back"
              >
                <Icon name="back" size={20} />
              </button>
            )}
            <span className={styles.mark}>
              <LogoMark size={38} label="AmaraGuest" />
            </span>
            <div className={styles.titles}>
              <span className={styles.venue}>{venue.name}</span>
              {/* Who is signed in and in what job, as Rhema's top bar says it
                  (Anthony, 2026-12-21). */}
              {/* No internet: said here, so nothing on the screen moves. */}
              <span className={styles.who} role="status">
                {weakNet?.copyFrom ? (
                  <>
                    <span className={styles.roomy}>Weak internet, </span>
                    <span className={styles.updated}>
                      updated {clock(weakNet.copyFrom, venue.timezone)}
                    </span>
                  </>
                ) : weakNet ? (
                  'Weak internet, still trying…'
                ) : myName ? (
                  `${myName} · ${jobWords}`
                ) : (
                  jobWords
                )}
              </span>
            </div>
          </div>
          <div className={styles.actions}>
            {venues.length > 1 && (
              <label className={styles.switcher}>
                <span className={styles.hidden}>Venue</span>
                <Icon name="swap" size={16} />
                <select value={venue.id} onChange={(e) => choose(e.target.value)}>
                  {venues.map((v) => (
                    <option key={v.venue.id} value={v.venue.id}>
                      {v.venue.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {hotel && <Bell />}
            <MoreMenu
              items={menuItems}
              initial={initial}
              email={email ?? ''}
              roleWords={jobWords}
              onLock={lock}
              onSignOut={askSignOut}
            />
          </div>
        </header>

        {/* ===== 2. The places, and the screen ===== */}
        <div className={styles.body}>
          {nav('rail')}
          <div className={styles.column}>
            {/* Requests waiting for this person, on every screen, above every
              other banner (REVIEW B1), beside the rail and never over it. */}
            {hotel && <RequestBanner role={role} here={path.startsWith('/requests')} />}
            <WaitingToSend db={db} userId={userId} zone={venue.timezone} />
            <main className={styles.main}>{allowed ? children : null}</main>
          </div>
        </div>
        {nav('tabs')}
        {leaving > 0 && (
          <ConfirmWindow
            title="Sign out?"
            why={`${leaving} ${leaving === 1 ? 'save is' : 'saves are'} still waiting on this device. Nobody else will see ${
              leaving === 1 ? 'it' : 'them'
            } until you sign in here again with internet.`}
            action="Sign out"
            run={async () => {
              await signOut()
              return null
            }}
            onDone={() => setLeaving(0)}
            onCancel={() => setLeaving(0)}
          />
        )}
      </div>
    </WaitingProvider>
  )
}
