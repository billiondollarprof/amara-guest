// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/page.tsx: Home, the first screen after sign in. Top to bottom, in
 * Anthony's order (2026-12-18, docs/product/HOME-SCREEN.md):
 *   1. the greeting by name, part of the top bar, with how full the venue is;
 *   2. four big buttons for what staff do most;
 *   3. one panel: four numbers for today, a divider, and the Arrivals chart
 *      with its note (Anthony, 2026-12-26; it was on a page of its own);
 *   4. Getting ready, until the venue is set up;
 *   5. In house now: the latest three guests and See all (InHouse.tsx).
 * 1 to 3 fill the first screenful on any device, the chart taking the height
 * that is left (.fold in home.module.css); the rest is below it.
 * Requests are not listed here (Anthony, 2026-12-21, REVIEW B3): the frame's
 * red banner and bell, and the Requests page, do that.
 * No Gold List on Home: it has its own big button.
 * A restaurant gets its own buttons and numbers (Restaurant.tsx): the
 * menu and the screens, no check ins and no Gold List.
 * The parts live beside this file, one each.
 *
 * Why: Rhema's home is easy for anybody to find their way from; this is
 * that idea in Amara's hospitality look (Anthony, 2026-12-14).
 *
 * Never: write anything. Home reads; the buttons lead to the rest.
 */
'use client'

import { placeWord, servesRequests } from '@amara/shared'
import { useAuth } from '@/lib/auth/session'
import { useVenue } from '@/lib/venues/context'
import { Actions } from './Actions'
import { Counts } from './Counts'
import { Hero } from './Hero'
import { InHouse } from './InHouse'
import { RestaurantActions, RestaurantCounts } from './Restaurant'
import { Steps } from './Steps'
import { TrendCard } from './TrendCard'
import { useWaiting } from '@/lib/requests/waiting'
import { navFor } from '../_shell/nav'
import { useToday } from './useToday'
import styles from './home.module.css'

export default function HomePage() {
  const { db, venue, canEdit, canDesk, seesGuests, seesAll, canPair, role, myName } = useVenue()
  const { userId } = useAuth()
  const restaurant = venue.kind === 'restaurant'
  const { today, problem, reload } = useToday(db, venue.id, restaurant)
  const word = placeWord(venue.kind)
  const waiting = useWaiting().mine.length
  const { keys } = navFor({
    kind: venue.kind,
    job: role,
    canEdit,
    canDesk,
    seesGuests,
    seesAll,
    canPair,
  })

  return (
    <div className={styles.home}>
      <div className={seesGuests && !restaurant ? styles.fold : styles.top}>
        <Hero
          venue={venue}
          inUse={
            restaurant ? new Set(today?.tvs.map((t) => t.room_id)).size : (today?.stays.length ?? 0)
          }
          total={today?.rooms.length ?? 0}
          showUse={restaurant || seesGuests}
          waiting={!restaurant && !seesGuests && servesRequests(role) ? waiting : null}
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
        {restaurant && canEdit ? (
          <RestaurantActions />
        ) : (
          <Actions
            keys={keys}
            canDesk={canDesk}
            placeWord={word}
            sells={role === 'kitchen' || role === 'bar'}
            waiting={waiting}
          />
        )}
        {restaurant && <RestaurantCounts today={today} />}
        {!restaurant && seesGuests && (
          <div className={styles.panel}>
            <Counts canPair={canPair} today={today} word={word} />
            <TrendCard key={venue.id} db={db} venueId={venue.id} timezone={venue.timezone} />
          </div>
        )}
      </div>
      {today && (restaurant ? canEdit : canDesk) && (
        <Steps
          today={today}
          canEdit={canEdit}
          canPair={canPair}
          word={word}
          restaurant={restaurant}
        />
      )}
      {today && !restaurant && seesGuests && <InHouse today={today} />}
    </div>
  )
}
