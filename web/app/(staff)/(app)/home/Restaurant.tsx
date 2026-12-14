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
import styles from './home.module.css'

// ===== 1. The four big buttons ==============================================
export function RestaurantActions({ canEdit }: { canEdit: boolean }) {
  const tiles = canEdit
    ? [
        { href: '/menu/', label: 'Add a dish', icon: 'plus', tone: styles.toneEmerald },
        { href: '/menu/', label: 'Mark sold out', icon: 'dish', tone: styles.toneCharcoal },
        { href: '/rooms/', label: 'Pair a screen', icon: 'tv', tone: styles.toneGold },
        { href: '/details/', label: 'Thank-you timing', icon: 'sliders', tone: styles.toneWine },
      ]
    : [
        { href: '/menu/', label: 'See the menu', icon: 'dish', tone: styles.toneEmerald },
        { href: '/rooms/', label: 'See the screens', icon: 'tv', tone: styles.toneCharcoal },
        { href: '/details/', label: 'See the details', icon: 'sliders', tone: styles.toneGold },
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

// ===== 2. The four numbers ===================================================
export function RestaurantCounts({ today }: { today: Today | null }) {
  const n = (value: number | undefined) => (today ? String(value ?? 0) : '…')
  const tiles = [
    { label: 'Dishes on the menu', value: n(today?.dishes.length), icon: 'dish', href: '/menu/' },
    {
      label: 'Sold out now',
      value: n(today?.dishes.filter((d) => d.sold_out).length),
      icon: 'ban',
      href: '/menu/',
    },
    { label: 'Screens', value: n(today?.rooms.length), icon: 'tv', href: '/rooms/' },
    { label: 'Screens paired', value: n(today?.tvs.length), icon: 'sparkle', href: '/rooms/' },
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
