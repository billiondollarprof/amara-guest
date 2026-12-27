// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Restaurant.tsx: the middle of Home for a restaurant: four big
 * buttons, four numbers and Getting ready, all about the menu and the
 * screens. A restaurant has no check ins and no Gold List.
 *
 * Why: the same Home a hotel has, so staff of both learn one layout, with
 * the jobs a restaurant really does (Anthony, 2026-12-14).
 *
 * Never: write anything. Home reads; the buttons lead to where work is done.
 */
import Link from 'next/link'
import { Icon } from '@/lib/ui/Icon'
import type { Today } from './useToday'
import keys from './actions.module.css'
import counts from './counts.module.css'
import styles from './home.module.css'

// ===== 1. The four big buttons ==============================================
export function RestaurantActions({ canEdit }: { canEdit: boolean }) {
  // One button for each place (Anthony, 2026-12-14: no redundant buttons).
  const tiles = canEdit
    ? [
        { href: '/menu/', label: 'The menu', icon: 'dish', tone: keys.toneEmerald },
        { href: '/rooms/', label: 'Pair a screen', icon: 'tv', tone: keys.toneOnyx },
        {
          href: '/details/',
          label: 'Thank-you timing',
          icon: 'sliders',
          tone: keys.toneChampagne,
        },
        {
          href: '/services/',
          label: 'Ordering website',
          icon: 'briefcase',
          tone: keys.toneIvory,
        },
      ]
    : [
        { href: '/menu/', label: 'See the menu', icon: 'dish', tone: keys.toneEmerald },
        { href: '/rooms/', label: 'See the screens', icon: 'tv', tone: keys.toneOnyx },
      ]
  return (
    <nav className={keys.actions} aria-label="Quick actions">
      {tiles.map((t) => (
        <Link key={t.label} href={t.href} className={`${keys.action} ${t.tone}`}>
          <span className={keys.actionIcon}>
            <Icon name={t.icon} size={22} />
          </span>
          <span className={keys.actionLabel}>{t.label}</span>
        </Link>
      ))}
    </nav>
  )
}

// ===== 2. The four numbers ===================================================
export function RestaurantCounts({ today }: { today: Today | null }) {
  const n = (value: number | undefined) => (today ? String(value ?? 0) : '…')
  const tiles = [
    { label: 'Dishes', value: n(today?.dishes.length), href: '/menu/' },
    {
      label: 'Sold out',
      value: n(today?.dishes.filter((d) => d.sold_out).length),
      href: '/menu/',
    },
    { label: 'Screens', value: n(today?.rooms.length), href: '/rooms/' },
    { label: 'TVs paired', value: n(today?.tvs.length), href: '/rooms/' },
  ]
  return (
    <section className={`${styles.panel} ${styles.alone} ${counts.counts}`} aria-label="Today">
      {tiles.map((t) => (
        <Link key={t.label} href={t.href} className={counts.count}>
          <span className={counts.countValue}>{t.value}</span>
          <span className={counts.countLabel}>{t.label}</span>
        </Link>
      ))}
    </section>
  )
}
