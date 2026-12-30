// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * inventory/NewDrink.tsx: a drink the store has never had. For a spirit or a
 * wine it asks the size on the label and how it is sold, then suggests how
 * many shots or glasses one bottle gives.
 *
 * Why: Anthony, 2026-12-30: the system suggests, the person agrees or types
 * their own. The shot this bar pours is remembered from the last drink.
 *
 * Never: ask about shots for a drink sold only by the bottle.
 */
'use client'

import {
  MEASURES,
  plural,
  sizeWords,
  suggestPours,
  type NewStockItem,
  type PouredKind,
} from '@amara/shared'
import type { StockItem } from '@/lib/inventory/data'
import panels from '@/lib/ui/panels.module.css'
import { Pick } from '@/lib/ui/Pick'
import styles from './inventory.module.css'

export type Draft = {
  name: string
  kind: 'plain' | PouredKind | ''
  unit: 'bottle' | 'can' | 'pack'
  sells: 'bottle' | 'pour' | 'both'
  // In ml, picked, or typed under Other.
  bottle: string
  otherBottle: string
  pour: string
  otherPour: string
  // What the person typed over the suggestion. null: they left it.
  pours: string | null
}
export const emptyDrink: Draft = {
  name: '',
  kind: '',
  unit: 'bottle',
  sells: 'both',
  bottle: '',
  otherBottle: '',
  pour: '',
  otherPour: '',
  pours: null,
}
const OTHER = 'other'

// ===== 1. The numbers behind the draft =======================================
function sizes(d: Draft, items: StockItem[]) {
  if (d.kind !== 'spirit' && d.kind !== 'wine') return null
  const m = MEASURES[d.kind]
  const last = items.find((i) => i.kind === d.kind && i.pour_ml)?.pour_ml
  const pourPick = d.pour || String(last ?? m.usual)
  const bottle_ml = d.bottle === OTHER ? Number(d.otherBottle || 0) * 10 : Number(d.bottle || 0)
  const pour_ml = pourPick === OTHER ? Number(d.otherPour || 0) : Number(pourPick)
  const suggested = suggestPours(bottle_ml, pour_ml)
  const pours = d.pours === null ? suggested : Number(d.pours || 0)
  const pourList = [...new Set([...m.pours, ...(last ? [last] : [])])].sort((a, b) => a - b)
  return { m, pourPick, pourList, bottle_ml, pour_ml, suggested, pours }
}

// The drink as it will be kept, or null while an answer is missing.
export function setUp(d: Draft, items: StockItem[]): NewStockItem | null {
  const name = d.name.trim()
  if (!name || !d.kind) return null
  const s = sizes(d, items)
  if (!s || d.sells === 'bottle') {
    const unit = s ? 'bottle' : d.unit
    return { name, kind: d.kind, sells: 'bottle', unit, pack_size: 1, pack: unit }
  }
  if (!s.bottle_ml || !s.pour_ml || !s.pours) return null
  return {
    name,
    kind: d.kind,
    sells: d.sells,
    unit: s.m.unit,
    pack_size: s.pours,
    pack: 'bottle',
    bottle_ml: s.bottle_ml,
    pour_ml: s.pour_ml,
  }
}

// ===== 2. The questions ======================================================
type Props = { draft: Draft; items: StockItem[]; onChange: (draft: Draft) => void }

export function NewDrink({ draft: d, items, onChange }: Props) {
  const s = sizes(d, items)
  const set = (part: Partial<Draft>) => onChange({ ...d, ...part })
  const number = (words: string) => words.replace(/\D/g, '').slice(0, 4)
  return (
    <>
      <label className={panels.label} htmlFor="new-name">
        Its name
      </label>
      <input
        id="new-name"
        className={panels.field}
        maxLength={60}
        value={d.name}
        onChange={(e) => set({ name: e.target.value })}
      />
      <p className={panels.label} id="new-kind">
        What is it?
      </p>
      <Pick
        options={[
          { value: 'spirit', label: 'Spirit' },
          { value: 'wine', label: 'Wine' },
          { value: 'plain', label: 'Beer or soft' },
        ]}
        value={d.kind}
        onPick={(kind) => onChange({ ...emptyDrink, name: d.name, kind })}
        labelledBy="new-kind"
        kind="radio"
      />
      {d.kind === 'plain' && (
        <>
          <p className={panels.label} id="new-unit">
            One of it is a
          </p>
          <Pick
            options={[
              { value: 'bottle', label: 'Bottle' },
              { value: 'can', label: 'Can' },
              { value: 'pack', label: 'Pack' },
            ]}
            value={d.unit}
            onPick={(unit) => set({ unit })}
            labelledBy="new-unit"
            kind="radio"
          />
        </>
      )}
      {s && (
        <>
          <p className={panels.label} id="new-sells">
            How do you sell it?
          </p>
          <Pick
            options={[
              { value: 'pour', label: s.m.unit === 'shot' ? 'Shots' : 'Glasses' },
              { value: 'bottle', label: 'Bottles' },
              { value: 'both', label: 'Both' },
            ]}
            value={d.sells}
            onPick={(sells) => set({ sells })}
            labelledBy="new-sells"
            kind="radio"
          />
        </>
      )}
      {s && d.sells !== 'bottle' && (
        <>
          <div className={styles.pair}>
            <div>
              <label className={panels.label} htmlFor="new-bottle">
                Size on the label
              </label>
              <select
                id="new-bottle"
                className={panels.field}
                value={d.bottle}
                onChange={(e) => set({ bottle: e.target.value, pours: null })}
              >
                <option value="" disabled>
                  Pick one
                </option>
                {s.m.bottles.map((ml) => (
                  <option key={ml} value={ml}>
                    {sizeWords(ml)}
                  </option>
                ))}
                <option value={OTHER}>Other</option>
              </select>
              {d.bottle === OTHER && (
                <input
                  className={`${panels.field} ${styles.under}`}
                  aria-label="Size on the label, in cl"
                  placeholder="In cl"
                  inputMode="numeric"
                  value={d.otherBottle}
                  onChange={(e) =>
                    set({ otherBottle: number(e.target.value).slice(0, 3), pours: null })
                  }
                />
              )}
            </div>
            <div>
              <label className={panels.label} htmlFor="new-pour">
                Your {s.m.unit}
              </label>
              <select
                id="new-pour"
                className={panels.field}
                value={s.pourPick}
                onChange={(e) => set({ pour: e.target.value, pours: null })}
              >
                {s.pourList.map((ml) => (
                  <option key={ml} value={ml}>
                    {ml} ml
                  </option>
                ))}
                <option value={OTHER}>Other</option>
              </select>
              {s.pourPick === OTHER && (
                <input
                  className={`${panels.field} ${styles.under}`}
                  aria-label={`Your ${s.m.unit}, in ml`}
                  placeholder="In ml"
                  inputMode="numeric"
                  value={d.otherPour}
                  onChange={(e) =>
                    set({ otherPour: number(e.target.value).slice(0, 3), pours: null })
                  }
                />
              )}
            </div>
          </div>
          {s.suggested > 0 && (
            <div className={styles.gives}>
              <label htmlFor="new-pours">
                <span className={styles.name}>One bottle gives</span>
                <span className={styles.hint}>
                  {s.pours === s.suggested ? 'Our suggestion' : `We suggested ${s.suggested}`}
                </span>
              </label>
              <input
                id="new-pours"
                className={panels.field}
                inputMode="numeric"
                value={d.pours ?? String(s.suggested)}
                onChange={(e) => set({ pours: number(e.target.value).slice(0, 3) })}
              />
              <span>{plural(s.m.unit)}</span>
            </div>
          )}
        </>
      )}
    </>
  )
}
