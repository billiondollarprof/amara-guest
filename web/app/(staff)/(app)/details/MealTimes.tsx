// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * MealTimes.tsx: breakfast, lunch and dinner. Each meal is one row of the
 * usual hours ("07:00 to 10:00"), picked with one tap, and Other, which
 * opens a start and an end to type.
 *
 * Used twice:
 *   - Details. The admin's times are the venue's standard. Front desk sees
 *     those as plain words, marked "Set by the admin"; a meal the admin has
 *     not set, front desk may fill in, and it is kept on this device.
 *   - The check in window, for the meals the admin has not set.
 *
 * Why: Anthony's rule, 2026-12-14 (lib/venues/meals.ts holds it in full),
 * and Rhema's "pick, never type".
 *
 * Never: offer a control on a meal the admin set to anybody without admin
 * access (the database refuses it too).
 */
'use client'

import { useState } from 'react'
import { MEALS, rangeWords, type MealName, type MealTimes as Times } from '@/lib/venues/meals'
import styles from '@/lib/ui/panels.module.css'

type Props = {
  // The meals to show, in order.
  meals: MealName[]
  times: Times
  // Meals shown as words only, marked "Set by the admin".
  locked?: MealName[]
  disabled?: boolean
  // Makes the ids unique when two of these could be on one page.
  idPrefix?: string
  onChange: (t: Times) => void
}

const EMPTY = { from: '', to: '' }

function Meal({
  meal,
  value,
  locked,
  disabled,
  idPrefix,
  onChange,
}: {
  meal: (typeof MEALS)[number]
  value: { from: string; to: string }
  locked: boolean
  disabled: boolean
  idPrefix: string
  onChange: (v: { from: string; to: string }) => void
}) {
  const isUsual = meal.usual.some((u) => u.from === value.from && u.to === value.to)
  const hasValue = !!(value.from || value.to)
  // Other opens by itself when the saved hours are not one of the usual.
  const [other, setOther] = useState(hasValue && !isUsual)
  const id = `${idPrefix}${meal.key}`
  const usualAt = meal.usual.findIndex((u) => u.from === value.from && u.to === value.to)
  // What the box shows: Other when opened, a usual hour, or Not served.
  const shown = other || (hasValue && usualAt < 0) ? 'other' : usualAt >= 0 ? String(usualAt) : ''

  if (locked)
    return (
      <div className={styles.meal}>
        <p className={styles.mealName}>
          {meal.label}
          <span className={styles.mealNote}>Set by the admin</span>
        </p>
        <p className={styles.mealSet}>{hasValue ? rangeWords(value) : 'Not served'}</p>
      </div>
    )

  return (
    <fieldset className={styles.meal} disabled={disabled}>
      <legend className={styles.mealName}>{meal.label}</legend>
      <select
        className={`${styles.field} ${styles.pickSelect}`}
        aria-label={`${meal.label} hours`}
        value={shown}
        onChange={(e) => {
          const v = e.target.value
          if (v === 'other') {
            setOther(true)
            return
          }
          setOther(false)
          if (v === '') onChange(EMPTY)
          else onChange(meal.usual[Number(v)] ?? EMPTY)
        }}
      >
        <option value="">Not served</option>
        {meal.usual.map((u, i) => (
          <option key={rangeWords(u)} value={String(i)}>
            {rangeWords(u)}
          </option>
        ))}
        <option value="other">Other hours</option>
      </select>
      {other && (
        <div className={`${styles.row} ${styles.mealOther}`}>
          <div>
            <label className={styles.label} htmlFor={`${id}-from`}>
              {meal.label} starts
            </label>
            <input
              id={`${id}-from`}
              type="time"
              className={styles.field}
              value={value.from}
              onChange={(e) => onChange({ ...value, from: e.target.value })}
            />
          </div>
          <div>
            <label className={styles.label} htmlFor={`${id}-to`}>
              {meal.label} ends
            </label>
            <input
              id={`${id}-to`}
              type="time"
              className={styles.field}
              value={value.to}
              onChange={(e) => onChange({ ...value, to: e.target.value })}
            />
          </div>
        </div>
      )}
    </fieldset>
  )
}

export function MealTimes({
  meals,
  times,
  locked = [],
  disabled = false,
  idPrefix = '',
  onChange,
}: Props) {
  return (
    <>
      {MEALS.filter((m) => meals.includes(m.key)).map((m) => (
        <Meal
          key={m.key}
          meal={m}
          value={times[m.key] ?? EMPTY}
          locked={locked.includes(m.key)}
          disabled={disabled}
          idPrefix={idPrefix}
          onChange={(v) => onChange({ ...times, [m.key]: v })}
        />
      ))}
    </>
  )
}
