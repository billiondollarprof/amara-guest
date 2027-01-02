// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Wordmark.tsx: the mark and the name beside it, for the landing page.
 *
 * Why: Anthony, 2027-01-02: "the word Amara is usually small letter, and the
 * word guest is capital letter, and the word guest is always gold colored". It
 * is drawn as amaraMED is, so the two read as one family. In a sentence: Name.tsx.
 *
 * Never: put a space in it, or GUEST in any colour but gold.
 */
import { LogoMark } from '@/lib/brand/Logo'
import styles from './frame.module.css'

export function Wordmark({ size = 36 }: { size?: number }) {
  return (
    <span className={styles.wordmark} role="img" aria-label="amaraGUEST">
      <LogoMark size={size} />
      <span aria-hidden="true">
        amara<em>GUEST</em>
      </span>
    </span>
  )
}
