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
 * Never: put two buttons that go to the same place. Never offer what the
 * person cannot do: front desk gets See rooms in place of Pair a TV; a
 * supervisor without admin access gets Check-Ins, to look, in place of
 * Check a guest in; a job that never sees guests gets only its rooms;
 * the kitchen and the bar, who have no Rooms, get Take an order.
 */
import Link from 'next/link'
import { Icon } from '@/lib/ui/Icon'
import styles from './home.module.css'

export function Actions({
  canEdit,
  canDesk = true,
  seesGuests = true,
  placeWord,
  sells = false,
  requests = null,
}: {
  canEdit: boolean
  canDesk?: boolean
  seesGuests?: boolean
  placeWord: string
  // The kitchen or the bar: takes orders when a guest rings.
  sells?: boolean
  // How many requests wait for this person; null: this job does not serve them.
  requests?: number | null
}) {
  const guestTiles = [
    {
      href: '/check-ins/',
      label: canDesk ? 'Check a guest in' : 'Check-Ins',
      icon: 'key',
      tone: styles.toneEmerald,
    },
    { href: '/in-house/', label: 'Guests in house', icon: 'users', tone: styles.toneOnyx },
    { href: '/gold-list/', label: 'Gold List', icon: 'crown', tone: styles.toneChampagne },
  ]
  const tiles = [
    ...(seesGuests ? guestTiles : []),
    !seesGuests && sells
      ? { href: '/in-house/', label: 'Take an order', icon: 'dish', tone: styles.toneIvory }
      : canEdit
        ? { href: '/rooms/', label: 'Pair a TV', icon: 'tv', tone: styles.toneIvory }
        : { href: '/rooms/', label: `See ${placeWord}`, icon: 'bed', tone: styles.toneIvory },
  ]
  return (
    <nav className={styles.actions} aria-label="Quick actions">
      {requests !== null && (
        <Link
          href="/requests/"
          className={`${styles.action} ${styles.actionWide} ${styles.toneEmerald}`}
        >
          <span className={styles.actionIcon}>
            <Icon name="bell" size={22} />
          </span>
          <span className={styles.actionLabel}>Requests</span>
          {requests > 0 && (
            <span className={styles.actionBadge} aria-label={`${requests} waiting for you`}>
              {requests}
            </span>
          )}
        </Link>
      )}
      {tiles.map((t) => (
        <Link key={t.label} href={t.href} className={`${styles.action} ${t.tone}`}>
          <span className={styles.actionIcon}>
            <Icon name={t.icon} size={22} />
          </span>
          <span className={styles.actionLabel}>{t.label}</span>
        </Link>
      ))}
    </nav>
  )
}
