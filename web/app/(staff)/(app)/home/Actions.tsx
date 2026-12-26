// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Actions.tsx: the four big buttons on Home, for the things staff do
 * most. Each is a raised key with a picture and a word, in Amara's own
 * colours: emerald, onyx, champagne gold and ivory.
 *
 * Why: a new receptionist should find check in without being shown. One
 * button for each place: checking out, extending a stay and payments all
 * happen on a guest in In house, so there is no separate Check out button
 * (Anthony, 2026-12-14: "Don't do redundant buttons").
 *
 * Requests (with its count) is the first key for the jobs that do requests:
 * front desk, kitchen, bar, housekeeping (Anthony, 2026-12-21).
 *
 * Which places are here is in shared/places.ts, 4 at most, and a place here is
 * not on the bottom bar as well (Anthony, 2026-12-23).
 *
 * Never: put two buttons that go to the same place. Never offer what the
 * person cannot do: a supervisor without admin access gets Check-Ins, to look, in place of
 * Check a guest in; a job that never sees guests gets only its rooms;
 * the kitchen and the bar, who have no Rooms, get Take an order.
 */
import Link from 'next/link'
import type { Place } from '@amara/shared'
import { Icon } from '@/lib/ui/Icon'
import type { BigKey } from '../_shell/nav'
import styles from './actions.module.css'

// Each place keeps its own colour for every job: check in is always emerald and
// the Gold List always gold (Anthony, 2026-12-26). Where there is no check in,
// the first button is the emerald one.
const TONES: Partial<Record<Place, string>> = {
  'in-house': styles.toneOnyx,
  screens: styles.toneOnyx,
  'gold-list': styles.toneChampagne,
}

export function Actions({
  keys,
  canDesk,
  placeWord,
  sells,
  waiting,
}: {
  keys: BigKey[]
  canDesk: boolean
  placeWord: string
  // The kitchen or the bar: takes orders when a guest rings.
  sells: boolean
  // How many requests wait for this person.
  waiting: number
}) {
  // What the button does, where that says more than the place's name.
  const words: Partial<Record<Place, [string, string?]>> = {
    'check-ins': [canDesk ? 'Check a guest in' : 'Check-Ins'],
    'in-house': sells ? ['Take an order', 'dish'] : ['Guests in house'],
    rooms: [`See ${placeWord}`],
  }
  const alone = keys.length === 1
  const emerald = keys.some((k) => k.place === 'check-ins') ? 'check-ins' : keys[0]?.place
  return (
    <nav className={styles.actions} aria-label="Quick actions">
      {keys.map((k) => {
        const [label, icon] = words[k.place] ?? [k.label]
        return (
          <Link
            key={k.place}
            href={k.href}
            className={`${styles.action} ${k.place === emerald ? styles.toneEmerald : (TONES[k.place] ?? styles.toneIvory)} ${alone ? styles.actionWide : ''}`}
          >
            <span className={styles.actionIcon}>
              <Icon name={icon ?? k.icon} size={22} />
            </span>
            <span className={styles.actionLabel}>{label}</span>
            {k.place === 'requests' && waiting > 0 && (
              <span className={styles.actionBadge} aria-label={`${waiting} waiting for you`}>
                {waiting}
              </span>
            )}
          </Link>
        )
      })}
    </nav>
  )
}
