// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/InHouse.tsx: who is in house now, at most three guests in room
 * order, with See all opening In house.
 *
 * Why: Anthony, 2026-12-18 (HOME-SCREEN.md section 6): three guests and
 * See all. The Gold List is off Home: it has its own quick button, and its
 * guests are not the people in the hotel now.
 *
 * Never: show phone numbers on Home; it is the screen most often seen over
 * a shoulder.
 *
 * Each guest opens their stay on In house (Anthony, 2026-12-14).
 */
import Link from 'next/link'
import { compareRooms, visitWords } from '@amara/shared'
import { Icon } from '@/lib/ui/Icon'
import type { Today } from './useToday'
import styles from './home.module.css'
import { Cut } from '@/lib/ui/Cut'

const SHOW = 3

function since(iso: string): string {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000)
  if (hours < 1) return 'just arrived'
  if (hours < 24) return `in for ${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? 'in for 1 day' : `in for ${days} days`
}

export function InHouse({ today }: { today: Today }) {
  const number = new Map(today.rooms.map((r) => [r.id, r.number]))
  const inHouse = [...today.stays].sort((a, b) =>
    compareRooms(number.get(a.room_id) ?? '', number.get(b.room_id) ?? ''),
  )
  return (
    <section className={styles.card} aria-labelledby="in-house">
      <div className={styles.cardHead}>
        <h2 id="in-house" className={styles.cardTitle}>
          In house now
        </h2>
        <Link href="/in-house/" className={styles.more}>
          See all <Icon name="arrow" size={16} />
        </Link>
      </div>
      {inHouse.length === 0 ? (
        <p className={styles.empty}>Nobody checked in yet today.</p>
      ) : (
        <ul className={styles.rows}>
          {inHouse.slice(0, SHOW).map((s) => (
            <li key={s.id}>
              <Link href={`/in-house/?stay=${s.id}`} className={`${styles.row} ${styles.rowLink}`}>
                <span className={styles.roomPill}>{number.get(s.room_id) ?? '?'}</span>
                <span className={styles.rowMain}>
                  <Cut className={styles.rowName}>{s.guest.name}</Cut>
                  <span className={styles.rowMeta}>{since(s.checked_in_at)}</span>
                </span>
                <span className={s.guest.gold_since ? styles.badgeGold : styles.badge}>
                  {s.guest.gold_since ? 'Gold List' : visitWords(s.visit_number)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {inHouse.length > SHOW && (
        <p className={styles.rowMeta}>and {inHouse.length - SHOW} more under See all</p>
      )}
    </section>
  )
}
