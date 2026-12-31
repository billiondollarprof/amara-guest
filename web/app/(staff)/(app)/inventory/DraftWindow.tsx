// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory/DraftWindow.tsx: a count was left halfway. What was counted so far,
 * then: continue, or delete it and start afresh.
 *
 * Why: Anthony, 2026-12-31: "it will show them what they were counting so they
 * can continue from where they stopped". The two choices are Rhema's
 * (components/drafts/DraftBack.tsx).
 *
 * Never: delete the draft without the person tapping it.
 */
'use client'

import { countedWhen, countOf, packWords } from '@amara/shared'
import type { StockItem } from '@/lib/inventory/data'
import type { Count } from '@/lib/inventory/count-draft'
import type { Draft } from '@/lib/drafts/drafts'
import { FloatingWindow } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import styles from './count.module.css'

type Props = {
  draft: Draft<Count>
  items: StockItem[]
  zone: string
  onContinue: () => void
  onAfresh: () => void
  onClose: () => void
}

export function DraftWindow({ draft, items, zone, onContinue, onAfresh, onClose }: Props) {
  const done = items.flatMap((item) => {
    const n = countOf(draft.value[item.id], item)
    return n === null ? [] : [{ item, n }]
  })
  return (
    <FloatingWindow
      title="Continue your count?"
      why={`You counted ${done.length} of ${items.length}, ${countedWhen(new Date(draft.savedAt).toISOString(), zone)}.`}
      onClose={onClose}
    >
      <ul className={styles.gaps}>
        {done.map(({ item, n }) => (
          <li key={item.id}>
            <strong className={styles.name}>{item.name}</strong>
            <span className={styles.was}>{packWords(n, item)}</span>
          </li>
        ))}
      </ul>
      <div className={`${panels.windowActions} ${styles.go}`}>
        <button type="button" className={panels.link} onClick={onAfresh}>
          Delete and start afresh
        </button>
        <button type="button" className={panels.primary} onClick={onContinue}>
          Continue
        </button>
      </div>
    </FloatingWindow>
  )
}
