// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/ui/PageHead.tsx: the top of every staff screen. A photograph of a
 * hotel under an emerald veil, the screen's name in Playfair, and a line
 * saying what it is for.
 *
 * Why: Amara's premium look puts pictures where people look first. A bare
 * heading on a white page looked like "a 1999 platform" (Anthony,
 * 2026-12-14). The pictures live in web/public/img, cropped from Amara's
 * own photographs with nothing of Amara's in them.
 *
 * Never: put a guest's details in the heading; it is seen over a shoulder.
 */
import styles from './pagehead.module.css'

export type Picture = 'lamp' | 'reception' | 'front-desk' | 'dining' | 'arrival'

type Props = {
  picture: Picture
  eyebrow?: string
  title: string
  line?: string
  children?: React.ReactNode
}

export function PageHead({ picture, eyebrow, title, line, children }: Props) {
  return (
    <header
      className={styles.head}
      style={{ '--picture': `url('/img/${picture}.webp')` } as React.CSSProperties}
    >
      {eyebrow && <p className={styles.eyebrow}>{eyebrow}</p>}
      <h1 className={styles.title}>{title}</h1>
      {line && <p className={styles.line}>{line}</p>}
      {children}
    </header>
  )
}
