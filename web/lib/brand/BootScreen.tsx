// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/brand/BootScreen.tsx: the screen while Amara opens. The mark breathes
 * in a soft gold ring, the name sits under it, and one quiet line says
 * what is happening.
 *
 * Why: Anthony, 2026-12-15: "Check the way Amara loads with its logo/icon
 * breathing and make sure this behaves like that." Matched from Amara's
 * boot screen (index.html, #amara-boot-screen: amaraBootGlow 2.2s, the
 * 62px mark, the name at 30px, "Just a moment" pulsing), on the same deep
 * green ground.
 *
 * Never: show for nothing (a screen that is ready shows itself); move for a
 * person who asked their device for less motion.
 */
import { LogoMark } from './Logo'
import styles from './brand.module.css'

export function BootScreen({ line = 'Just a moment' }: { line?: string }) {
  return (
    <div className={styles.boot} role="status" aria-label={`Amara. ${line}`}>
      <div className={styles.bootLogo}>
        <span className={styles.breathe}>
          <LogoMark size={62} />
        </span>
        <span className={styles.name} style={{ fontSize: 30 }} aria-hidden="true">
          Am<em>ara</em>
        </span>
      </div>
      <span className={styles.bootLine} aria-hidden="true">
        {line}
      </span>
    </div>
  )
}
