// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * page.tsx: the first landing page, plain until the Scrollcraft one.
 *
 * Why: the app comes first (Anthony, 2026-12-13); this page only says what
 * Amara Guest is and leads to sign in.
 *
 * Never: claim a hotel, a number or a result we do not have.
 */
import Link from 'next/link'
import { Logo } from '@/lib/brand/Logo'
import styles from './page.module.css'

export default function Home() {
  return (
    <main className={styles.page}>
      <p className={styles.mark}>
        <Logo size={104} tone="dark" />
      </p>
      <h1 className={styles.title}>Your guest&apos;s name on the screen, before they unpack.</h1>
      <p className={styles.line}>
        In-room TV displays, a Concierge and Private Opinions, for hotels that want every stay to
        feel personal.
      </p>
      <Link className={styles.signIn} href="/sign-in/">
        Sign in
      </Link>
    </main>
  )
}
