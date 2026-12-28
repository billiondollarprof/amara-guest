// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/Tiles.tsx: a page of big Concierge buttons, three across:
 * the drawing, the number to dial, the name, and one line under it (or
 * what became of the guest's request).
 *
 * Why: the first page and each group's page are the same thing to look at
 * and to work, so they are the same code.
 *
 * Never: hear the remote (Concierge.tsx does); hold more than six.
 */
import type { RefObject } from 'react'
import { TileIcon } from './TileIcon'
import styles from './concierge.module.css'

export type Tile = {
  key: string
  // Its drawing, by name (TileIcon.tsx).
  icon: string
  title: string
  line: string
  dial: string | null
  // "Asked at 9:12 pm" or "Done": once asked, that is the news.
  state: string | null
}

export function Tiles({
  tiles,
  at,
  lit,
  grid,
  onPick,
}: {
  tiles: Tile[]
  at: number
  // Off while the remote is on "Exit app".
  lit: boolean
  grid: RefObject<HTMLDivElement | null>
  onPick: (i: number) => void
}) {
  return (
    <div ref={grid} className={`${styles.grid} ${tiles.length <= 3 ? styles.few : ''}`} role="list">
      {tiles.map((tile, i) => (
        <button
          key={tile.key}
          type="button"
          role="listitem"
          data-tile={tile.key}
          className={`${styles.tile} ${i === at && lit ? styles.on : ''}`}
          onClick={() => onPick(i)}
        >
          <span className={styles.top}>
            <TileIcon name={tile.icon} />
            {tile.dial && <span className={styles.dial}>or dial {tile.dial}</span>}
          </span>
          <span className={styles.tileTitle}>{tile.title}</span>
          {tile.state ? (
            <span className={`${styles.state} ${tile.state === 'Done' ? styles.done : ''}`}>
              {tile.state}
            </span>
          ) : (
            <span className={styles.line}>{tile.line}</span>
          )}
        </button>
      ))}
    </div>
  )
}
