// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/_order/Icon.tsx: a Concierge drawing on the phone, in emerald. The same
 * drawings as the TV's (lib/concierge/icons.ts).
 *
 * Why: the guest finds the same towel and fork they saw on the TV.
 *
 * Never: carry meaning alone; the words are always beside it.
 */
import { PATHS } from '../../../lib/concierge/icons'
import styles from './order.module.css'

export function Icon({ name }: { name: string }) {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name] ?? PATHS.desk} />
    </svg>
  )
}
