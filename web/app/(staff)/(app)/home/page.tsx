// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/page.tsx: Home, the first screen after sign in. Top to bottom, in
 * Anthony's order (2026-12-18, docs/product/HOME-SCREEN.md):
 *   1. the greeting by name, on a photograph, with how full the venue is;
 *   2. four big buttons for what staff do most;
 *   3. four numbers for today;
 *   4. Arrivals: the chart and its note (TrendCard.tsx);
 *   5. Requests for you: what guests asked for, for this person's job
 *      (RequestsCard.tsx), hidden when nothing is waiting; the frame adds
 *      the banner and the bell (_shell/WaitingBanner.tsx, Bell.tsx);
 *   6. Getting ready, until the venue is set up;
 *   7. In house now: three guests and See all (InHouse.tsx).
 * No Gold List on Home: it has its own big button.
 * A restaurant gets its own buttons and numbers (Restaurant.tsx): the
 * menu and the screens, no check ins and no Gold List.
 * The parts live beside this file, one each.
 *
 * Why: Rhema's home is easy for anybody to find their way from; this is
 * that idea in Amara's hospitality look (Anthony, 2026-12-14).
 *
 * Never: write anything but a request ticked done (Rhema's Home does the
 * same with its work cards). Home reads; the buttons lead to the rest.
 */
'use client'

import { placeWord, servesRequests } from '@amara/shared'
import { useAuth } from '@/lib/auth/session'
import { useVenue } from '@/lib/venues/context'
import { Actions } from './Actions'
import { Counts } from './Counts'
import { Hero } from './Hero'
import { InHouse } from './InHouse'
import { RequestsCard } from './RequestsCard'
import { RestaurantActions, RestaurantCounts } from './Restaurant'
import { Steps } from './Steps'
import { TrendCard } from './TrendCard'
import { useWaiting } from '@/lib/requests/waiting'
import { useToday } from './useToday'
import styles from './home.module.css'

export default function HomePage() {
  const { db, venue, canEdit, canDesk, seesGuests, role, myName } = useVenue()
  const { userId } = useAuth()
  const restaurant = venue.kind === 'restaurant'
  const { today, problem, reload } = useToday(db, venue.id, restaurant)
  const word = placeWord(venue.kind)
  const waiting = useWaiting().mine.length

  return (
    <div className={styles.home}>
      <Hero
        venue={venue}
        inUse={restaurant ? (today?.tvs.length ?? 0) : (today?.stays.length ?? 0)}
        total={today?.rooms.length ?? 0}
        showUse={restaurant || seesGuests}
        userId={userId}
        fullName={myName}
      />
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}{' '}
          <button type="button" className={styles.retry} onClick={() => void reload()}>
            Try again
          </button>
        </p>
      )}
      {restaurant ? (
        <>
          <RestaurantActions canEdit={canEdit} />
          <RestaurantCounts today={today} />
        </>
      ) : (
        <>
          <Actions
            canEdit={canEdit}
            canDesk={canDesk}
            seesGuests={seesGuests}
            placeWord={word}
            requests={servesRequests(role) ? waiting : null}
          />
          {seesGuests && <Counts today={today} word={word} />}
          {seesGuests && <TrendCard db={db} venueId={venue.id} timezone={venue.timezone} />}
          {servesRequests(role) && (
            <RequestsCard db={db} venueId={venue.id} currency={venue.currency} />
          )}
        </>
      )}
      {today && (restaurant ? canEdit : canDesk) && (
        <Steps today={today} canEdit={canEdit} word={word} restaurant={restaurant} />
      )}
      {today && !restaurant && seesGuests && <InHouse today={today} />}
    </div>
  )
}
