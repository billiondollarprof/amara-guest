// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/page.tsx: where the QR code on a TV leads: Private Opinions, on the
 * guest's phone (PLAN.md section 3). BUILD 4.1 builds the real page (a
 * question, emoji to tap, a note); until then it says so plainly.
 *
 * Never: ask for anything here before 4.1 is built; nothing is saved.
 */
import styles from './o.module.css'

export const metadata = { title: 'Private Opinions' }

export default function OpinionsPage() {
  return (
    <main className={styles.page}>
      <p className={styles.mark}>Private Opinions</p>
      <h1 className={styles.title}>Thank you for scanning.</h1>
      <p className={styles.line}>
        Sharing your opinion from here opens very soon. Until then, please tell a member of staff.
        We would love to hear it.
      </p>
    </main>
  )
}
