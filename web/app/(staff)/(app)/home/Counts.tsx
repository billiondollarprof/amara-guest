// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Counts.tsx: four numbers for today: guests in house, rooms free,
 * guests on the Gold List, rooms with a TV. Each is also a link to the
 * screen that explains it.
 *
 * Why: a manager glancing at Home should know the state of the house in
 * one look, the way the big hotel systems open on today's picture.
 *
 * Never: show a number the database did not give (no guessing while
 * loading: three dots until it arrives).
 */
import Link from 'next/link'
import { Icon } from '@/lib/ui/Icon'
import type { Today } from './useToday'
import styles from './home.module.css'

export function Counts({ today, word }: { today: Today | null; word: string }) {
  const n = (value: number | undefined) => (today ? String(value ?? 0) : '…')
  const occupied = new Set(today?.stays.map((s) => s.room_id) ?? [])
  const tiles = [
    { label: 'Guests in house', value: n(today?.stays.length), icon: 'users', href: '/check-ins/' },
    {
      label: `${word.charAt(0).toUpperCase() + word.slice(1)} free`,
      value: n(today ? today.rooms.filter((r) => !occupied.has(r.id)).length : undefined),
      icon: 'key',
      href: '/check-ins/',
    },
    { label: 'On the Gold List', value: n(today?.gold.length), icon: 'crown', href: '/gold-list/' },
    { label: 'TVs paired', value: n(today?.tvs.length), icon: 'tv', href: '/rooms/' },
  ]
  return (
    <section className={styles.counts} aria-label="Today">
      {tiles.map((t) => (
        <Link key={t.label} href={t.href} className={styles.count}>
          <span className={styles.countIcon}>
            <Icon name={t.icon} size={18} />
          </span>
          <span className={styles.countValue}>{t.value}</span>
          <span className={styles.countLabel}>{t.label}</span>
        </Link>
      ))}
    </section>
  )
}
