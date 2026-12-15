// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/brand/BootScreen.tsx: the screen while AmaraGuest opens. The mark,
 * with its double gold ring, breathes, and one quiet line says what is
 * happening. No name here: inside the app the mark goes alone.
 *
 * Why: Anthony, 2026-12-15: "Check the way Amara loads with its logo/icon
 * breathing and make sure this behaves like that", then "what if the gold
 * ring becomes part of the logo itself ... double gold ring". Matched from
 * Amara's boot screen (index.html, #amara-boot-screen: amaraBootGlow 2.2s,
 * "Just a moment" pulsing), on the same deep green ground.
 *
 * Never: show for nothing (a screen that is ready shows itself); move for a
 * person who asked their device for less motion.
 */
import { LogoMark } from './Logo'
import styles from './brand.module.css'

export function BootScreen({ line = 'Just a moment' }: { line?: string }) {
  return (
    <div className={styles.boot} role="status" aria-label={`AmaraGuest. ${line}`}>
      <div className={styles.bootLogo}>
        <span className={styles.breathe}>
          <LogoMark size={120} />
        </span>
      </div>
      <span className={styles.bootLine} aria-hidden="true">
        {line}
      </span>
    </div>
  )
}
