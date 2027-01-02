// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Typed.tsx: "Welcome to amaraGUEST. Your suite is ready", typed on the
 * shut doors, read for about a second, then the doors open.
 *
 * Why: Anthony, 2027-01-02: "a type writing that will type the stuff really fast
 * ... in the way they're able to read it, maybe up to one second".
 *
 * The typing is in the styles (doors.module.css), so it starts with the page and
 * does not wait for the scripts. How long it all takes is --wait in
 * frame.module.css: longer words here need a longer wait there.
 *
 * Never: read letter by letter to a screen reader (the doors are hidden from it).
 */
import type { CSSProperties } from 'react'
import styles from './doors.module.css'

const LINES = [
  ['Welcome to amara', 'GUEST'],
  ['Your suite is ready', ''],
] as const

const letters = (words: string, from: number) =>
  [...words].map((letter, i) => (
    <i key={i} style={{ '--k': from + i } as CSSProperties}>
      {letter}
    </i>
  ))

export function Typed() {
  // A breath of 4 letters between the two lines.
  const second = LINES[0].join('').length + 4
  return (
    <div className={styles.typed}>
      <p>
        {letters(LINES[0][0], 0)}
        <b>{letters(LINES[0][1], LINES[0][0].length)}</b>
      </p>
      <p>{letters(LINES[1][0], second)}</p>
    </div>
  )
}
