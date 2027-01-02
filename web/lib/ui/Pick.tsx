// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/ui/Pick.tsx: pick one of a few things. A row of quick buttons where they
 * all fit on one line, a drop down where they do not.
 *
 * Why: Anthony, 2026-12-28: "when you have more than three buttons ... make it
 * a drop down", and "if they cannot enter one line even on mobile, then put it
 * as a drop down on mobile and one line on a desktop or tablet".
 *   - Up to 3 choices: buttons, if they fit on one line.
 *   - More than 3: a drop down on a phone, buttons on one line on a tablet or
 *     a computer, and a drop down there too when the line is too short.
 *
 * Never: let the buttons wrap to a second line, or write a row of choices in
 * a screen by hand. Every one of them is a Pick.
 */
'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import panels from './panels.module.css'
import own from './pick.module.css'

// ===== 1. What it is given ===================================================
export type PickOption<T extends string> = { value: T; label: string }

type Props<T extends string> = {
  options: readonly PickOption<T>[]
  // Nothing picked yet: null or ''.
  value: T | '' | null | undefined
  onPick: (value: T) => void
  // What the choice is: spoken, or the id of the words above it.
  label?: string
  labelledBy?: string
  // Words beside the drop down, where nothing above says what it is.
  caption?: string
  // The first line of the drop down while nothing is picked.
  empty?: string
  // Given when a choice may be taken back: the empty line then does it, and
  // so does a second press on the button.
  onClear?: () => void
  disabled?: boolean
  // press: a filter or a setting. radio: one answer of a form. tab: a screen's part.
  kind?: 'press' | 'radio' | 'tab'
  // The row in another shape (the Menu's tabs).
  look?: { row?: string; item?: string; on?: string }
}

const PHONE = '(max-width: 599px)'
const FEW = 3

export function Pick<T extends string>(props: Props<T>) {
  const { options, value, onPick, label, labelledBy, caption, onClear, disabled = false } = props
  const { empty = 'Pick one', kind = 'press' } = props
  const look = props.look ?? { row: panels.choices, item: panels.choice, on: panels.choiceOn }
  const box = useRef<HTMLDivElement | null>(null)
  const ruler = useRef<HTMLDivElement | null>(null)
  const [asRow, setAsRow] = useState(true)
  const many = options.length > FEW

  // ===== 2. One line, or a drop down =========================================
  // The ruler holds every choice out of sight, one on top of the other, so the
  // line can be added up while the drop down shows. Before the screen draws,
  // so nothing jumps.
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !ruler.current) return
      const row = getComputedStyle(ruler.current)
      const words = [...ruler.current.children].map((w) => w.getBoundingClientRect().width)
      const line =
        words.reduce((sum, w) => sum + w, 0) +
        (parseFloat(row.columnGap) || 0) * (words.length - 1) +
        parseFloat(row.paddingLeft) +
        parseFloat(row.paddingRight) +
        parseFloat(row.borderLeftWidth) +
        parseFloat(row.borderRightWidth)
      const tooSmall = many && window.matchMedia(PHONE).matches
      // The room it could have, and not the room it has now: beside another thing
      // the box is only as wide as the drop down in it, and would never go back.
      const was = box.current.style.width
      box.current.style.width = '100%'
      const room = box.current.clientWidth
      box.current.style.width = was
      setAsRow(!tooSmall && line <= room + 0.5)
    }
    measure()
    const watch = new ResizeObserver(measure)
    if (box.current) watch.observe(box.current)
    for (const word of ruler.current?.children ?? []) watch.observe(word)
    return () => watch.disconnect()
  }, [many, options.length])

  // ===== 3. What shows ========================================================
  const said = labelledBy ? { 'aria-labelledby': labelledBy } : { 'aria-label': label }
  const role = kind === 'radio' ? 'radiogroup' : kind === 'tab' ? 'tablist' : 'group'
  const state = (on: boolean) =>
    kind === 'radio'
      ? { role: 'radio', 'aria-checked': on }
      : kind === 'tab'
        ? { role: 'tab', 'aria-selected': on }
        : { 'aria-pressed': on }
  return (
    <div className={own.box} ref={box}>
      <div className={own.ruler} aria-hidden="true">
        <div className={`${look.row} ${own.line}`} ref={ruler}>
          {options.map((o) => (
            <i key={o.value} className={`${look.item} ${own.word}`} data-words={o.label} />
          ))}
        </div>
      </div>
      {asRow ? (
        <div className={`${look.row} ${own.line}`} role={role} {...said}>
          {options.map((o) => {
            const on = o.value === value
            return (
              <button
                key={o.value}
                type="button"
                {...state(on)}
                className={`${look.item} ${own.item} ${on ? look.on : ''}`}
                disabled={disabled}
                onClick={() => (on && onClear ? onClear() : onPick(o.value))}
              >
                {o.label}
              </button>
            )
          })}
        </div>
      ) : (
        <div className={own.drop}>
          {caption && (
            <span className={own.caption} aria-hidden="true">
              {caption}
            </span>
          )}
          <select
            className={panels.field}
            {...said}
            value={value ?? ''}
            disabled={disabled}
            onChange={(e) => (e.target.value ? onPick(e.target.value as T) : onClear?.())}
          >
            {(!value || onClear) && (
              <option value="" disabled={!onClear}>
                {empty}
              </option>
            )}
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  )
}
