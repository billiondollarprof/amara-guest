// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * admin/page.tsx: Admin, everything a person with admin access sets up, in
 * one place: Staff, Invite, the activity log, rooms and prices, the TVs, the menu, details, services,
 * what was removed, and automations.
 *
 * Why: Anthony, 2026-12-23: "there's a section that's supposed to be called
 * admin". Rhema's Admin (web/app/admin/page.tsx) studied and matched: one
 * page, tabs, and the tab kept in the address (?tab=invite), so a refresh or
 * a link opens the right one. On a phone the tabs are one drop down, by the
 * rule that more than 3 or 4 choices is a drop down.
 *
 * Never: be the only guard. Somebody without admin access is sent Home by
 * the shell (nav.ts), and the database checks every read and change again.
 */
'use client'

import { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { placeWord } from '@amara/shared'
import { PageHead } from '@/lib/ui/PageHead'
import { useVenue } from '@/lib/venues/context'
import { ActivityPanel } from '../team/ActivityPanel'
import { AutomationsBody } from '../automations/AutomationsBody'
import { DetailsBody } from '../details/DetailsBody'
import { MenuBody } from '../menu/MenuBody'
import { RemovedPanel } from '../removed/RemovedPanel'
import { RoomsPanel } from '../rooms/RoomsPanel'
import { ServicesPanel } from '../services/ServicesPanel'
import { TeamPanel } from '../team/TeamPanel'
import { TvsBody } from '../tvs/TvsBody'
import panels from '@/lib/ui/panels.module.css'
import styles from './admin.module.css'

// ===== 1. The tabs, the people first ==========================================
const TABS = [
  'staff',
  'invite',
  'activity',
  'rooms',
  'tvs',
  'menu',
  'details',
  'services',
  'removed',
  'automations',
] as const
type Tab = (typeof TABS)[number]

function tabWords(tab: Tab, kind: 'hotel' | 'restaurant'): string {
  if (tab === 'rooms') {
    const word = placeWord(kind)
    return kind === 'hotel' ? 'Rooms and prices' : word.charAt(0).toUpperCase() + word.slice(1)
  }
  if (tab === 'tvs') return 'TVs'
  return tab.charAt(0).toUpperCase() + tab.slice(1)
}

function Admin() {
  const { db, venue, canEdit } = useVenue()
  const router = useRouter()
  const address = useSearchParams()
  const asked = address.get('tab')
  const tab: Tab = TABS.find((t) => t === asked) ?? 'staff'
  const go = (next: string) => router.replace(`/admin/?tab=${next}`, { scroll: false })
  if (!canEdit) return null
  const common = { db, venue, canEdit }

  return (
    <>
      <PageHead
        picture="reception"
        eyebrow={venue.name}
        title="Admin"
        line="Your team, your rooms and prices, and everything you set up."
      />

      {/* ===== 2. The tabs: a row on a computer, a drop down on a phone ===== */}
      <div className={styles.row} role="tablist" aria-label="Admin">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`admin-${t}`}
            aria-selected={t === tab}
            aria-controls="admin-panel"
            onClick={() => go(t)}
          >
            {tabWords(t, venue.kind)}
          </button>
        ))}
      </div>
      <div className={styles.drop}>
        <label htmlFor="admin-show">Show</label>
        <select
          id="admin-show"
          className={panels.field}
          value={tab}
          onChange={(e) => go(e.target.value)}
        >
          {TABS.map((t) => (
            <option key={t} value={t}>
              {tabWords(t, venue.kind)}
            </option>
          ))}
        </select>
      </div>

      {/* ===== 3. What the tab holds ===== */}
      <div id="admin-panel" role="tabpanel" aria-label={tabWords(tab, venue.kind)}>
        {(tab === 'staff' || tab === 'invite') && (
          <TeamPanel key={venue.id} db={db} venue={venue} tab={tab} />
        )}
        {tab === 'activity' && (
          <ActivityPanel key={venue.id} db={db} venue={venue} startWith={address.get('who')} />
        )}
        {tab === 'rooms' && (
          <RoomsPanel
            key={venue.id}
            db={db}
            venueId={venue.id}
            kind={venue.kind}
            currency={venue.currency}
            canEdit={canEdit}
            canPair={canEdit}
          />
        )}
        {tab === 'tvs' && <TvsBody key={venue.id} />}
        {tab === 'menu' && <MenuBody key={venue.id} />}
        {tab === 'details' && <DetailsBody key={venue.id} />}
        {tab === 'services' && <ServicesPanel key={venue.id} {...common} />}
        {tab === 'removed' && <RemovedPanel key={venue.id} {...common} />}
        {tab === 'automations' && <AutomationsBody />}
      </div>
    </>
  )
}

// The address is read in the browser, so the page waits for it.
export default function AdminPage() {
  return (
    <Suspense fallback={null}>
      <Admin />
    </Suspense>
  )
}
