// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Name.tsx: the name inside a sentence: amara in small letters, GUEST in
 * capitals and gold.
 *
 * Why: Anthony, 2027-01-02: "anywhere you are writing it to, whether as a word
 * mark or whether as inside of text, Amara is small letter, Guest is capital".
 *
 * Never: put a space in it, or write it another way on this page.
 */
import styles from './frame.module.css'

export const Name = () => (
  <span className={styles.name}>
    amara<b>GUEST</b>
  </span>
)
