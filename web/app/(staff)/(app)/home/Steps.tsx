// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/Steps.tsx: "Getting ready", three steps for a new venue: add the
 * rooms, pair a TV, check in the first guest. Each step says if it is done
 * and links to where it is done. It leaves Home once all three are done.
 *
 * Why: a new owner should never wonder what to do next.
 *
 * Never: show steps the person cannot do (front desk sees no Pair a TV).
 */
import Link from 'next/link'
import { Icon } from '@/lib/ui/Icon'
import type { Today } from './useToday'
import styles from './home.module.css'

export function Steps({ today, canEdit, word }: { today: Today; canEdit: boolean; word: string }) {
  const steps = [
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
      line: 'Open Amara Guest on the TV, then type its 6 letters on the room.',
      href: '/rooms/',
      show: canEdit,
    },
    {
      done: today.stays.length > 0 || today.gold.length > 0,
      title: 'Check in your first guest',
      line: 'Their TV greets them by name.',
      href: '/check-ins/',
      show: true,
    },
  ].filter((s) => s.show)
  const done = steps.filter((s) => s.done).length
  if (done === steps.length) return null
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
                <span className={styles.rowName}>{s.title}</span>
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
