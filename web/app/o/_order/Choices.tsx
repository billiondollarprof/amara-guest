// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/_order/Choices.tsx: under the question on the guest's phone, what they
 * may have brought: Order food, Order drinks, Ask for something.
 *
 * Why: Anthony, 2026-12-28: the page asks how they are doing first, "and
 * then offers them the order if they need anything".
 *
 * Never: show a button the hotel switched off.
 */
import { conciergeOffer } from '@amara/shared'
import { FALLBACK, MENU_OF, stateWords, type Job } from '../../../lib/concierge/offer'
import { Icon } from './Icon'
import type { GuestOffer } from './talk'
import styles from './order.module.css'

export type View = Job | 'ask'

export const placeOf = (offer: GuestOffer, job: Job) =>
  (offer.departments.find((d) => d.job === job)?.name ?? FALLBACK[job]).replace(/^the /i, '')
export const dishesOf = (offer: GuestOffer, job: Job) =>
  offer.menu.filter((d) => d.department === job)
// Everything to ask for that is not a menu. A department with no menu yet
// is asked for here too, and calls the room.
export const thingsOf = (offer: GuestOffer) =>
  conciergeOffer(offer.off).filter((i) => {
    const job = MENU_OF[i.kind]
    return !job || dishesOf(offer, job).length === 0
  })

export function Choices({
  offer,
  answered,
  onOpen,
}: {
  offer: GuestOffer
  answered: boolean
  onOpen: (view: View) => void
}) {
  const cards: { view: View; icon: string; title: string; line: string; state: string | null }[] =
    []
  for (const [kind, icon, title] of [
    ['room_service', 'food', 'Order food'],
    ['bar_service', 'drinks', 'Order drinks'],
  ] as const) {
    const job = MENU_OF[kind]
    if (!job || offer.off.includes(kind) || dishesOf(offer, job).length === 0) continue
    cards.push({
      view: job,
      icon,
      title,
      line: `From the ${placeOf(offer, job)}, to your room`,
      state: stateWords(offer.asks, kind, true),
    })
  }
  const things = thingsOf(offer)
  if (things.length > 0)
    cards.push({
      view: 'ask',
      icon: 'desk',
      title: 'Ask for something',
      line: `${things
        .slice(0, 2)
        .map((t, i) => (i === 0 ? t.title : t.title.charAt(0).toLowerCase() + t.title.slice(1)))
        .join(', ')}${things.length > 2 ? ' and more' : ''}`,
      state: null,
    })
  if (cards.length === 0) return null
  return (
    <section className={styles.choices} aria-label="Order from your phone">
      <h2 className={styles.lead}>Need anything {answered ? 'else' : 'right now'}?</h2>
      {cards.map((c) => (
        <button key={c.view} type="button" className={styles.card} onClick={() => onOpen(c.view)}>
          <Icon name={c.icon} />
          <span className={styles.words}>
            <span className={styles.name}>{c.title}</span>
            <span className={c.state ? styles.state : styles.line}>{c.state ?? c.line}</span>
          </span>
          <span className={styles.go} aria-hidden="true">
            ›
          </span>
        </button>
      ))}
    </section>
  )
}
