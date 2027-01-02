// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/QrCard.tsx: the one card every QR code on the TV sits on. Ivory paper in
 * a dark panel with a gold edge, two or three words, and a seal on its top
 * edge saying whose code it is: the hotel's letter, or a sign such as Wi-Fi.
 *
 * Why: Anthony, 2026-12-30: "design that QR code card so it looks even more
 * premium ... a bit of gold ... everything is about intentionality."
 *
 * Never: more than a title and one line; the code explains the rest once
 * scanned. Never a second design of card for a code somewhere else.
 */
import type { ReactNode } from 'react'
import { Qr } from './Qr'
import styles from './code.module.css'

export function QrCard({
  value,
  label,
  title,
  line,
  seal,
  size = 'corner',
}: {
  value: string
  label: string
  title: string
  line?: string
  seal: ReactNode
  // corner: beside the show. large: the page is about this code.
  size?: 'corner' | 'large'
}) {
  return (
    <figure className={`${styles.card} ${size === 'large' ? styles.large : ''}`}>
      <span className={styles.seal} aria-hidden="true">
        {seal}
      </span>
      <div className={styles.paper}>
        <Qr value={value} label={label} />
      </div>
      <figcaption>
        <b>{title}</b>
        {line && <span>{line}</span>}
      </figcaption>
    </figure>
  )
}
