// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/InfoStrip.tsx: the small details along the foot of the TV, in
 * Anthony's design: Wi-Fi, the numbers to dial from the room phone,
 * breakfast, lunch and dinner, checkout. A small gold label over each, a hairline above.
 * Only what the hotel has filled in shows; nothing at all if none is.
 *
 * Why: he asked for this information "smaller and at the bottom", so the
 * welcome and the guest's name lead (2026-12-14).
 *
 * Never: show more than a guest needs from the bed. No staff names.
 */
import type { Details } from './link'
import type { CSSProperties } from 'react'
import styles from './info.module.css'

// "06:30" -> "6:30 am", "12:00" -> "12 noon", "22:00" -> "10 pm".
export function clockWords(hhmm: string | null): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm ?? '')
  if (!m) return ''
  const hour = Number(m[1])
  const minutes = m[2] === '00' ? '' : `:${m[2]}`
  if (hour === 12 && !minutes) return '12 noon'
  if (hour === 0 && !minutes) return 'midnight'
  const twelve = hour % 12 === 0 ? 12 : hour % 12
  return `${twelve}${minutes} ${hour < 12 ? 'am' : 'pm'}`
}

// True when the hotel has filled in anything a guest would be told.
export function hasDetails(d: Details | undefined): boolean {
  return !!d && !!(d.wifiName || d.dial.length || mealLines(d).length || d.checkoutTime)
}

// Each meal with both times, as "Breakfast" and "6:30 am to 10:30 am".
function mealLines(d: Details): { meal: string; hours: string }[] {
  const meals: [string, string | null | undefined, string | null | undefined][] = [
    ['Breakfast', d.breakfastFrom, d.breakfastTo],
    ['Lunch', d.lunchFrom, d.lunchTo],
    ['Dinner', d.dinnerFrom, d.dinnerTo],
  ]
  return meals
    .filter(([, from, to]) => from && to)
    .map(([meal, from, to]) => ({ meal, hours: `${clockWords(from!)} to ${clockWords(to!)}` }))
}

type Props = { details: Details | undefined; inline?: boolean }

// Line drawings beside the headings, as in Anthony's design.
const ICONS = {
  wifi: 'M3 9a13 13 0 0 1 18 0M6 12.5a8.5 8.5 0 0 1 12 0M9 16a4.2 4.2 0 0 1 6 0M12 19.4v.1',
  dial: 'M6 3h3l2 5-2.5 1.7a12 12 0 0 0 5.8 5.8L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z',
  meals: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.4 2',
  out: 'M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3.5 21h17M14.2 12v.1',
}
type Line = { soft?: string; dial?: string; words: string }
type Column = { icon: keyof typeof ICONS; label: string; lines: Line[] }

export function InfoStrip({ details, inline = false }: Props) {
  if (!details) return null
  const columns: Column[] = []
  if (details.wifiName)
    columns.push({
      icon: 'wifi',
      label: 'Wi-Fi',
      lines: [
        { words: details.wifiName },
        ...(details.wifiPassword ? [{ soft: 'Password ', words: details.wifiPassword }] : []),
      ],
    })
  if (details.dial.length)
    columns.push({
      icon: 'dial',
      label: 'Dial from your room phone',
      lines: details.dial.map((d) => ({ dial: d.number, words: d.label })),
    })
  // One meal keeps its own name as the label; two or three share "Meals".
  const meals = mealLines(details)
  if (meals.length === 1)
    columns.push({ icon: 'meals', label: meals[0]!.meal, lines: [{ words: meals[0]!.hours }] })
  if (meals.length > 1)
    columns.push({
      icon: 'meals',
      label: 'Meals',
      lines: meals.map((m) => ({ soft: `${m.meal}  `, words: m.hours })),
    })
  if (details.checkoutTime)
    columns.push({
      icon: 'out',
      label: 'Checkout',
      lines: [{ words: `By ${clockWords(details.checkoutTime)}` }],
    })
  if (!columns.length) return null
  // How long the row is, in letters: each column's longest line, or its
  // heading, which is set smaller and in capitals.
  const chars = columns.reduce((sum, c) => {
    const lines = c.lines.map((l) => (l.dial?.length ?? 0) + 2 + `${l.soft ?? ''}${l.words}`.length)
    return sum + Math.max(c.label.length * 0.86 + 2, ...lines)
  }, 0)
  return (
    <dl
      className={`${styles.strip} ${inline ? styles.inline : ''}`}
      aria-label="Good to know"
      style={{ '--chars': Math.max(chars, 40) } as CSSProperties}
    >
      {columns.map((c) => (
        <div key={c.label} className={styles.column}>
          <dt className={styles.label}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICONS[c.icon]} />
            </svg>
            {c.label}
          </dt>
          {c.lines.map((line) => (
            <dd key={`${line.dial}${line.soft}${line.words}`} className={styles.line}>
              {line.dial && <span className={styles.key}>{line.dial}</span>}
              {line.dial && '  '}
              {line.soft && <span className={styles.soft}>{line.soft}</span>}
              {line.words}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  )
}
