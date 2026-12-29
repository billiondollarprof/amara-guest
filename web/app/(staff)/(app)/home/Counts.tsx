// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Counts.tsx: four numbers for today, the top of Home's panel: in house, rooms free,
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
import type { Today } from './useToday'
import styles from './counts.module.css'

export function Counts({
  today,
  word,
  canEdit,
}: {
  today: Today | null
  word: string
  canEdit: boolean
}) {
  const n = (value: number | undefined) => (today ? String(value ?? 0) : '…')
  const occupied = new Set(today?.stays.map((s) => s.room_id) ?? [])
  const tiles = [
    { label: 'In house', value: n(today?.stays.length), href: '/in-house/' },
    {
      label: `${word.charAt(0).toUpperCase() + word.slice(1)} free`,
      value: n(today ? today.rooms.filter((r) => !occupied.has(r.id)).length : undefined),
      href: '/check-ins/',
    },
    { label: 'Gold List', value: n(today?.gold.length), href: '/gold-list/' },
    { label: 'TVs paired', value: n(today?.tvs.length), href: canEdit ? '/tvs/' : '/rooms/' },
  ]
  return (
    <section className={styles.counts} aria-label="Today">
      {tiles.map((t) => (
        <Link key={t.label} href={t.href} className={styles.count}>
          <span className={styles.countValue}>{t.value}</span>
          <span className={styles.countLabel}>{t.label}</span>
        </Link>
      ))}
    </section>
  )
}
