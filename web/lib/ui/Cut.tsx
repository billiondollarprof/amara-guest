// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/ui/Cut.tsx: words kept to one line. A single word that does not fit
 * is made a little smaller first; words that still do not fit are cut with
 * "…", and tapping them shows the whole line, tapping again folds it back.
 *
 * Why: Anthony, 2026-12-16 (OPEN 64): "when you click that ... it displays
 * the remaining aspect of that line ... whatever you click, it goes back
 * to the way it was." And: "we try as much as possible not to get that ...
 * on a name ... it's actually the adjustment that makes it." The shape is
 * Rhema's LogLine (web/app/admin/_parts/LogLine.tsx): only a cut line can
 * be tapped.
 *
 * The one line itself (nowrap, overflow hidden, text-overflow ellipsis)
 * comes from the className the screen passes, so each screen keeps its own
 * look.
 *
 * Inside a row that opens a window, only the "…" end is the tap; when the
 * words are open, a tap on them folds them back.
 *
 * Never: hold an amount of money (an amount always shows whole; give it
 * room instead); open the row or window it sits in when the tap was meant
 * for the "…".
 */
'use client'

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  className?: string
  // The tag to use: span by default; b or small where the screen needs it.
  as?: 'span' | 'b' | 'small' | 'strong' | 'dd'
}

// A word smaller than this share of its size is too small to read.
const SMALLEST = 0.78

export function Cut({ children, className, as = 'span' }: Props) {
  const box = useRef<HTMLElement>(null)
  const [cut, setCut] = useState(false)
  const [open, setOpen] = useState(false)
  // Inside a button or a link the "…" can be tapped, but is not a second
  // button for a screen reader: the row already is one.
  const [inside, setInside] = useState(false)
  // The whole words, shown on hover with a mouse while they are cut.
  const [whole, setWhole] = useState('')

  // ===== 1. Does it fit? Checked again whenever its box changes size =======
  useLayoutEffect(() => {
    const el = box.current
    if (!el || open) return
    const check = () => {
      el.style.fontSize = ''
      const words = (el.textContent ?? '').trim()
      if (el.scrollWidth > el.clientWidth + 1 && !/\s/.test(words)) {
        // One word: smaller, never cut, as far as it stays easy to read.
        const base = parseFloat(getComputedStyle(el).fontSize)
        const scale = Math.max(SMALLEST, (el.clientWidth / el.scrollWidth) * 0.98)
        el.style.fontSize = `${(base * scale).toFixed(2)}px`
      }
      setCut(el.scrollWidth > el.clientWidth + 1)
      setWhole(words)
      setInside(!!el.parentElement?.closest('button, a'))
    }
    check()
    const watcher = new ResizeObserver(check)
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [open, children])

  // ===== 2. Tap to open, tap to fold ========================================
  const tappable = cut || open
  const toggle = (event: React.SyntheticEvent) => {
    // Inside a row that opens something, only a tap on the "…" end opens
    // the words; a tap anywhere else still opens the row, as before.
    const el = box.current
    if (inside && !open && el && 'clientX' in event) {
      const right = el.getBoundingClientRect().right
      const em = parseFloat(getComputedStyle(el).fontSize)
      if ((event as React.MouseEvent).clientX < right - em * 2.2) return
    }
    // The tap is for the words, not for the row they sit in.
    event.stopPropagation()
    event.preventDefault()
    setOpen(!open)
  }
  const Tag = as
  return (
    <Tag
      ref={box as never}
      className={className}
      data-cut={cut ? '' : undefined}
      title={cut && !open ? whole : undefined}
      style={
        open
          ? {
              whiteSpace: 'normal',
              overflow: 'visible',
              textOverflow: 'clip',
              overflowWrap: 'break-word',
            }
          : tappable
            ? { cursor: 'pointer' }
            : undefined
      }
      role={tappable && !inside ? 'button' : undefined}
      tabIndex={tappable && !inside ? 0 : undefined}
      aria-expanded={tappable && !inside ? open : undefined}
      onClick={tappable ? toggle : undefined}
      onKeyDown={
        tappable && !inside
          ? (event: React.KeyboardEvent) => {
              if (event.key === 'Enter' || event.key === ' ') toggle(event)
            }
          : undefined
      }
    >
      {children}
    </Tag>
  )
}
