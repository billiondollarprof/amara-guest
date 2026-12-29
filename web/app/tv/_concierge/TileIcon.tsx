// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/TileIcon.tsx: the line drawing on each Concierge button.
 *
 * Why: a guest knows a fork, a bed and a bell from across the room, in any
 * language. One line weight for all, in the gold of the TV's small words.
 *
 * Never: carry meaning alone; the words are always beside it.
 */
import { PATHS } from '../../../lib/concierge/icons'
import styles from './concierge.module.css'

export function TileIcon({ name }: { name: string }) {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name] ?? PATHS.desk} />
    </svg>
  )
}
