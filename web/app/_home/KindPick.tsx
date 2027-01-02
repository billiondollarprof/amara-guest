// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/KindPick.tsx: Hotel, Restaurant, Lounge. Three choices side by side, on
 * the key card and in the menu.
 *
 * Why: somebody who runs only a restaurant or a lounge tells us once, and the
 * page speaks to them (words.ts).
 */
import { KINDS, WORDS, type Kind } from './words'
import styles from './kind.module.css'

export function KindPick({ kind, onPick }: { kind: Kind; onPick: (kind: Kind) => void }) {
  return (
    <div className={styles.kinds} role="group" aria-label="What do you run?">
      {KINDS.map((k) => (
        <button key={k} type="button" aria-pressed={k === kind} onClick={() => onPick(k)}>
          {WORDS[k].label}
        </button>
      ))}
    </div>
  )
}
