// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Steps.tsx: "Getting ready", three steps for a new venue: add the
 * rooms, pair a TV, check in the first guest. Each step says if it is done
 * and links to where it is done. It leaves Home once all three are done.
 * A restaurant's three: add the screens, pair one, add the first dish.
 *
 * Why: a new owner should never wonder what to do next.
 *
 * Never: show steps the person cannot do (Add your rooms needs admin access,
 * Pair a TV its tick).
 */
import Link from 'next/link'
import { Icon } from '@/lib/ui/Icon'
import type { Today } from './useToday'
import styles from './home.module.css'
import { Cut } from '@/lib/ui/Cut'

type Props = {
  today: Today
  canEdit: boolean
  canPair: boolean
  word: string
  restaurant?: boolean
}

export function Steps({ today, canEdit, canPair, word, restaurant = false }: Props) {
  const all = restaurant
    ? restaurantSteps(today, canEdit)
    : hotelSteps(today, canEdit, canPair, word)
  const steps = all.filter((s) => s.show)
  const done = steps.filter((s) => s.done).length
  if (steps.length === 0 || done === steps.length) return null
  return draw(steps, done)
}

type Step = { done: boolean; title: string; line: string; href: string; show: boolean }

// A restaurant: its screens, then pairing them, then its menu. Only the
// owner, a manager or a supervisor can do these, so front desk sees none.
function restaurantSteps(today: Today, canEdit: boolean): Step[] {
  return [
    {
      done: today.rooms.length > 0,
      title: 'Add your screens',
      line: 'Name each one for where it hangs: Main hall, Bar, Terrace.',
      href: '/rooms/',
      show: canEdit,
    },
    {
      done: today.tvs.length > 0,
      title: 'Pair a screen',
      line: 'Open amaraGUEST on the TV, scan it with your phone, then pick its place.',
      href: '/tvs/',
      show: canEdit,
    },
    {
      done: today.dishes.length > 0,
      title: 'Add your first dish',
      line: 'Your screens show the menu, dish by dish, with prices.',
      href: '/menu/',
      show: canEdit,
    },
  ]
}

function hotelSteps(today: Today, canEdit: boolean, canPair: boolean, word: string): Step[] {
  return [
    {
      done: today.rooms.length > 0,
      title: `Add your ${word}`,
      line: 'A run like 101 to 120 takes one go.',
      href: '/rooms/',
      show: canEdit,
    },
    {
      done: today.tvs.length > 0,
      title: 'Pair a TV',
      line: 'Open amaraGUEST on the TV, scan it with your phone, then pick the room.',
      href: '/tvs/',
      show: canPair,
    },
    {
      done: today.stays.length > 0 || today.gold.length > 0,
      title: 'Check in your first guest',
      line: 'Their TV greets them by name.',
      href: '/check-ins/',
      show: true,
    },
  ]
}

function draw(steps: Step[], done: number) {
  return (
    <section className={styles.steps} aria-labelledby="getting-ready">
      <div className={styles.cardHead}>
        <h2 id="getting-ready" className={styles.cardTitle}>
          Getting ready
        </h2>
        <span className={styles.stepsCount}>
          {done} of {steps.length} done
        </span>
      </div>
      <ol className={styles.stepList}>
        {steps.map((s, i) => (
          <li key={s.title}>
            <Link href={s.href} className={`${styles.step} ${s.done ? styles.stepDone : ''}`}>
              <span className={styles.stepMark}>
                {s.done ? <Icon name="check" size={16} /> : i + 1}
              </span>
              <span className={styles.rowMain}>
                <Cut className={styles.rowName}>{s.title}</Cut>
                <span className={styles.rowMeta}>{s.done ? 'Done' : s.line}</span>
              </span>
              {!s.done && <Icon name="arrow" size={18} />}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}
