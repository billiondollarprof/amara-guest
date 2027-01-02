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

const WELCOME = ['Welcome to amara', 'GUEST'] as const

const letters = (words: string, from: number) =>
  [...words].map((letter, i) => (
    <i key={i} style={{ '--k': from + i } as CSSProperties}>
      {letter}
    </i>
  ))

export function Typed({ line }: { line: string }) {
  // A breath of 4 letters between the two lines.
  const second = WELCOME.join('').length + 4
  return (
    <div className={styles.typed}>
      <p>
        {letters(WELCOME[0], 0)}
        <b>{letters(WELCOME[1], WELCOME[0].length)}</b>
      </p>
      <p>{letters(line, second)}</p>
    </div>
  )
}
