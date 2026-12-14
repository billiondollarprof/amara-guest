// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/Shell.tsx: the frame around every staff screen once a venue is
 * set up. A deep emerald top bar with the venue's name, a side rail of the
 * screens on a desktop, the same screens as a bar at the bottom of a phone.
 *
 * Why: Rhema's layout, which staff learn in a minute: the same five places,
 * always in the same spot, each with a picture and a word (Anthony,
 * 2026-12-14: "It makes it easy for people to know where to go").
 *
 * Never: hold data for a screen. Each screen loads its own.
 */
'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useAuth } from '@/lib/auth/session'
import { useVenue } from '@/lib/venues/context'
import { warm } from '@/lib/early/warm'
import { Icon } from '@/lib/ui/Icon'
import { navItems } from './nav'
import styles from './shell.module.css'

const ROLE_WORDS = {
  owner: 'Owner',
  manager: 'Manager',
  supervisor: 'Supervisor',
  front_desk: 'Front desk',
} as const

export function Shell({ children }: { children: React.ReactNode }) {
  const { lock, signOut, email } = useAuth()
  const { db, venue, venues, role, choose } = useVenue()
  const path = usePathname()

  // Load what staff need once they are in a venue (request 30).
  useEffect(() => {
    void warm(db, venue)
  }, [db, venue])
  const items = navItems(venue.kind)
  const initial = (email || venue.name).trim().charAt(0).toUpperCase()

  const nav = (where: 'rail' | 'tabs') => (
    <nav className={styles[where]} aria-label="Screens">
      {items.map((item) => {
        const here = path === item.href || path === item.href.slice(0, -1)
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`${styles.navItem} ${here ? styles.navOn : ''}`}
            aria-current={here ? 'page' : undefined}
          >
            <Icon name={item.icon} size={where === 'rail' ? 22 : 21} />
            <span>{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )

  return (
    <div className={styles.frame}>
      {/* ===== 1. The top bar ===== */}
      <header className={styles.bar}>
        <div className={styles.brand}>
          <span className={styles.mark} aria-hidden="true">
            A
          </span>
          <div className={styles.names}>
            <span className={styles.product}>
              Amara <em>Guest</em>
            </span>
            <span className={styles.venue}>{venue.name}</span>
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
          <span className={styles.person} title={email || undefined}>
            <span className={styles.avatar} aria-hidden="true">
              {initial}
            </span>
            <span className={styles.role}>{ROLE_WORDS[role]}</span>
          </span>
          <button type="button" className={styles.barButton} onClick={lock}>
            <Icon name="lock" size={16} />
            <span>Lock</span>
          </button>
          <button type="button" className={styles.barButton} onClick={() => void signOut()}>
            <Icon name="out" size={16} />
            <span>Sign out</span>
          </button>
        </div>
      </header>

      {/* ===== 2. The places, and the screen ===== */}
      <div className={styles.body}>
        {nav('rail')}
        <main className={styles.main}>{children}</main>
      </div>
      {nav('tabs')}
    </div>
  )
}
