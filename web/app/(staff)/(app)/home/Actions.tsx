// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Actions.tsx: the four big buttons on Home, for the things staff do
 * most. Each is a solid tile with a picture and a word (Rhema's quick
 * actions, in Amara's colours: emerald, charcoal, gold, wine).
 *
 * Why: a new receptionist should find check in without being shown.
 *
 * Never: offer what the person cannot do. Front desk gets Rooms in place
 * of Pair a TV.
 */
import Link from 'next/link'
import { Icon } from '@/lib/ui/Icon'
import styles from './home.module.css'

export function Actions({ canEdit, placeWord }: { canEdit: boolean; placeWord: string }) {
  const tiles = [
    { href: '/check-ins/', label: 'Check a guest in', icon: 'key', tone: styles.toneEmerald },
    { href: '/check-ins/', label: 'Check a guest out', icon: 'out', tone: styles.toneCharcoal },
    { href: '/gold-list/', label: 'Gold List', icon: 'crown', tone: styles.toneGold },
    canEdit
      ? { href: '/rooms/', label: 'Pair a TV', icon: 'tv', tone: styles.toneWine }
      : { href: '/rooms/', label: `See ${placeWord}`, icon: 'bed', tone: styles.toneWine },
  ]
  return (
    <nav className={styles.actions} aria-label="Quick actions">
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
