// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/page.tsx: Home, the first screen after sign in. Top to bottom:
 *   1. the greeting, on a photograph, with how full the venue is;
 *   2. four big buttons for what staff do most;
 *   3. four numbers for today;
 *   4. Requests for you: what guests asked for, for this person's job
 *      (RequestsCard.tsx), hidden when nothing is waiting;
 *   5. Getting ready, until the venue is set up;
 *   6. who is in house now, and the Gold List.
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
import { useVenue } from '@/lib/venues/context'
import { Actions } from './Actions'
import { Counts } from './Counts'
import { Hero } from './Hero'
import { Lists } from './Lists'
import { RequestsCard } from './RequestsCard'
import { RestaurantActions, RestaurantCounts } from './Restaurant'
import { Steps } from './Steps'
import { useToday } from './useToday'
import styles from './home.module.css'

export default function HomePage() {
  const { db, venue, canEdit, canDesk, seesGuests, role } = useVenue()
  const restaurant = venue.kind === 'restaurant'
  const { today, problem, reload } = useToday(db, venue.id, restaurant)
  const word = placeWord(venue.kind)

  return (
    <div className={styles.home}>
      <Hero
        venue={venue}
        inUse={restaurant ? (today?.tvs.length ?? 0) : (today?.stays.length ?? 0)}
        total={today?.rooms.length ?? 0}
        showUse={restaurant || seesGuests}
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
          <Actions canEdit={canEdit} canDesk={canDesk} seesGuests={seesGuests} placeWord={word} />
          {servesRequests(role, canDesk) && (
            <RequestsCard
              db={db}
              venueId={venue.id}
              currency={venue.currency}
              role={role}
              desk={canDesk}
            />
          )}
          {seesGuests && <Counts today={today} word={word} />}
        </>
      )}
      {today && (restaurant ? canEdit : canDesk) && (
        <Steps today={today} canEdit={canEdit} word={word} restaurant={restaurant} />
      )}
      {today && !restaurant && seesGuests && <Lists today={today} />}
    </div>
  )
}
