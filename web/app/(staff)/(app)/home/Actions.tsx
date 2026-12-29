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
 * Always 4, for every job: they are part of the design (Anthony, 2026-12-29).
 * Which ones is in shared/places.ts; the bar may repeat them.
 *
 * Never: put two buttons that go to the same place. Never offer what the
 * person cannot do: a supervisor without admin access gets Check-Ins, to look, in place of
 * Check a guest in; a job that never sees guests gets no guest's button; the
 * kitchen and the bar get Take an order.
 */
import Link from 'next/link'
import type { Place } from '@amara/shared'
import { Icon } from '@/lib/ui/Icon'
import { useAuth } from '@/lib/auth/session'
import { LOCK, type BigKey } from '../_shell/nav'
import styles from './actions.module.css'

// Each place keeps its own colour for every job: check in is always emerald and
// the Gold List always gold (Anthony, 2026-12-26). Where there is no check in,
// the first button is the emerald one. The rest take the colours still free, so
// the 4 are always emerald, onyx, gold and ivory.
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
    'in-house': sells ? ['Take an order', 'plus'] : ['Guests in house'],
    rooms: [`See ${placeWord}`],
    menu: ['See the menu'],
    screens: ['See the screens'],
    lock: ['Lock screen'],
  }
  const { lock } = useAuth()
  const emerald = keys.some((k) => k.place === 'check-ins') ? 'check-ins' : keys[0]?.place
  const taken = keys.map((k) => k.place !== emerald && TONES[k.place])
  const free = [styles.toneOnyx, styles.toneChampagne, styles.toneIvory].filter(
    (tone) => !taken.includes(tone),
  )
  const toneOf = (place: Place) =>
    place === emerald
      ? styles.toneEmerald
      : (TONES[place] ?? (free.length > 1 ? free.shift() : free[0]))
  return (
    <nav className={styles.actions} aria-label="Quick actions">
      {keys.map((k) => {
        const [label, icon] = words[k.place] ?? [k.label]
        const look = `${styles.action} ${toneOf(k.place)}`
        const inside = (
          <>
            <span className={styles.actionIcon}>
              <Icon name={icon ?? k.icon} size={22} />
            </span>
            <span className={styles.actionLabel}>{label}</span>
            {k.place === 'requests' && waiting > 0 && (
              <span className={styles.actionBadge} aria-label={`${waiting} waiting for you`}>
                {waiting}
              </span>
            )}
          </>
        )
        // Lock is not a screen, so it is a button.
        return k.href === LOCK ? (
          <button key={k.place} type="button" className={look} onClick={lock}>
            {inside}
          </button>
        ) : (
          <Link key={k.place} href={k.href} className={look}>
            {inside}
          </Link>
        )
      })}
    </nav>
  )
}
