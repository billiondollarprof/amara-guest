// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory/ItemWindow.tsx: one drink's sum since it was last counted: what
 * it started with, what came, what was sold and wasted, and what should be
 * left.
 *
 * Why: Anthony, 2026-12-30: "it didn't show me what was sold." Sold and
 * wasted are two lines, and the last one is what a count is held against.
 *
 * Never: change anything here.
 */
'use client'

import { countedWhen, packWords, shouldBe } from '@amara/shared'
import type { StockItem, StockPlace } from '@/lib/inventory/data'
import { FloatingWindow } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import styles from './inventory.module.css'

type Props = {
  item: StockItem
  place: StockPlace
  zone: string
  onClose: () => void
  onCount: () => void
}

export function ItemWindow({ item, place, zone, onClose, onCount }: Props) {
  const left = shouldBe(item)
  const rows: [string, string][] = [
    ['Last count', String(item.start)],
    ['Received', item.received ? `+ ${item.received}` : '0'],
    [place === 'store' ? 'Given out' : 'Sold', item.sold ? `− ${item.sold}` : '0'],
    ['Wasted', item.wasted ? `− ${item.wasted}` : '0'],
  ]
  return (
    <FloatingWindow
      title={item.name}
      why={
        item.counted_at
          ? `Counted${item.counted_by ? ` by ${item.counted_by}` : ''} ${countedWhen(item.counted_at, zone)}.`
          : undefined
      }
      onClose={onClose}
    >
      <dl className={styles.sum}>
        {rows.map(([word, n]) => (
          <div key={word}>
            <dt>{word}</dt>
            <dd>{n}</dd>
          </div>
        ))}
        <div className={styles.total}>
          <dt>
            Should be left
            <small>{packWords(left, item)}</small>
          </dt>
          <dd>{left}</dd>
        </div>
      </dl>
      <div className={panels.windowActions}>
        <button type="button" className={panels.link} onClick={onClose}>
          Close
        </button>
        <button type="button" className={panels.primary} onClick={onCount}>
          Count it now
        </button>
      </div>
    </FloatingWindow>
  )
}
