// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/TileIcon.tsx: the line drawing on each Concierge button.
 *
 * Why: a guest knows a fork, a bed and a bell from across the room, in any
 * language. One line weight for all, in the gold of the TV's small words.
 *
 * Never: carry meaning alone; the words are always beside it.
 */
import styles from './concierge.module.css'

const PATHS: Record<string, string> = {
  food: 'M7 3v7a2 2 0 0 0 4 0V3M9 12v9M9 3v6M17 3c-2 1-3 4-3 7 0 2 1 3 3 3v8',
  drinks: 'M5 4h14l-7 8zM12 12v8M8 20h8M8 7.5h8',
  housekeeping:
    'M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z',
  desk: 'M4 18h16M6 18a6 6 0 0 1 12 0M12 12V9M10 9h4M3 21h18',
  rides:
    'M3 16.5v-4l3-1 2.5-4h6l3.5 4 3 1v4h-1.5M15.5 16.5h-7M4.5 16.5H3M6 11.5h12M11.5 7.5v4M4.5 16.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15.5 16.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  info: 'M4 9.5a12 12 0 0 1 16 0M7 13a7.5 7.5 0 0 1 10 0M10 16.3a3 3 0 0 1 4 0M12 19.5h.01',
  towels: 'M3 5h18M6 5v14h9V5M15 15h3V5M6 16h9',
  pillows: 'M4 7c5-1.5 11-1.5 16 0-1.2 3.5-1.2 6.5 0 10-5 1.5-11 1.5-16 0 1.2-3.5 1.2-6.5 0-10z',
  toiletries: 'M4 10h12v11H4zM10 10V6M7 6h6a3 3 0 0 1 3 2.5M4 15h12',
  cleaning: 'M14 3l-3 9M8 12h7l2 8H5zM9 16v4M13 16v4',
  laundry: 'M5 3h14v18H5zM5 7h14M12 17.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM8 5h.01',
  wake_up: 'M12 21a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zM12 9.5v4l2.5 1.5M4 6l3-3M20 6l-3-3',
  late_checkout: 'M6 3h10v18H6zM13 12h.01M19 9l2.5 3-2.5 3M16 12h5',
  call_me:
    'M6 4h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4 6a2 2 0 0 1 2-2z',
  taxi: 'M3 16.5v-4l3-1 2.5-4h6l3.5 4 3 1v4h-1.5M15.5 16.5h-7M4.5 16.5H3M6 11.5h12M11.5 7.5v4M4.5 16.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15.5 16.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M10 7.5V5h3.5v2.5',
  airport:
    'M12 3c1 0 1.5 1.5 1.5 3v4l7 4.5V17l-7-2.5V19l2 1.5V22L12 21l-3.5 1v-1.5l2-1.5v-4.5l-7 2.5v-2.5l7-4.5V6c0-1.5.5-3 1.5-3z',
}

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
