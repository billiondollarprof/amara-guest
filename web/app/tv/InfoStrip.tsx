// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/InfoStrip.tsx: the small details along the foot of the TV, in
 * Anthony's design: Wi-Fi, the numbers to dial from the room phone,
 * breakfast, checkout. A small gold label over each, a hairline above.
 * Only what the hotel has filled in shows; nothing at all if none is.
 *
 * Why: he asked for this information "smaller and at the bottom", so the
 * welcome and the guest's name lead (2026-12-14).
 *
 * Never: show more than a guest needs from the bed. No staff names.
 */
import type { Details } from './link'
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
  return (
    !!d && !!(d.wifiName || d.dial.length || (d.breakfastFrom && d.breakfastTo) || d.checkoutTime)
  )
}

type Props = { details: Details | undefined; inline?: boolean }

export function InfoStrip({ details, inline = false }: Props) {
  if (!details) return null
  const columns: { label: string; lines: string[] }[] = []
  if (details.wifiName)
    columns.push({
      label: 'Wi-Fi',
      lines: [
        details.wifiName,
        ...(details.wifiPassword ? [`Password ${details.wifiPassword}`] : []),
      ],
    })
  if (details.dial.length)
    columns.push({
      label: 'Dial from your room phone',
      lines: details.dial.map((d) => `${d.number}  ${d.label}`),
    })
  if (details.breakfastFrom && details.breakfastTo)
    columns.push({
      label: 'Breakfast',
      lines: [`${clockWords(details.breakfastFrom)} to ${clockWords(details.breakfastTo)}`],
    })
  if (details.checkoutTime)
    columns.push({ label: 'Checkout', lines: [`By ${clockWords(details.checkoutTime)}`] })
  if (!columns.length) return null
  return (
    <dl className={`${styles.strip} ${inline ? styles.inline : ''}`} aria-label="Good to know">
      {columns.map((c) => (
        <div key={c.label} className={styles.column}>
          <dt className={styles.label}>{c.label}</dt>
          {c.lines.map((line) => (
            <dd key={line} className={styles.line}>
              {line}
            </dd>
          ))}
        </div>
      ))}
    </dl>
  )
}
