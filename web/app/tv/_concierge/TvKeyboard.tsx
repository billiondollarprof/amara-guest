// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/TvKeyboard.tsx: Amara Guest's own keyboard on the TV, for
 * searching the menu when the TV's keyboard does not appear. Three rows of
 * letters and a space, then Delete, Clear and Done. The arrows move, OK
 * types; MenuPanel.tsx works the keys (shared/remote.ts keyboardMove).
 *
 * Why: Anthony, 2026-12-16 (BOOKINGS-AND-BILLS.md section 11): "Amara
 * Guest's own keyboard shows on the screen: the arrows move between the
 * letters, OK types one, and the list narrows as letters are added." It
 * opens only when the guest asks for it, so it never covers the TV's own.
 *
 * Never: open by itself in a plain browser; hold the words (MenuPanel does).
 */
'use client'

import { TV_KEYS } from '@amara/shared'
import own from './menu.module.css'

// The space key is one letter wide, so it shows the space mark; a screen
// reader still says "Space".
const SHOW: Record<string, string> = { ' ': '␣' }
const SAY: Record<string, string> = { ' ': 'Space' }

export function TvKeyboard({
  at,
  typed,
  onPress,
}: {
  at: number
  typed: string
  onPress: (index: number) => void
}) {
  return (
    <div className={own.keyboard} role="group" aria-label="Keyboard">
      <p className={own.typed} aria-live="polite">
        {typed || <span className={own.typedEmpty}>Type a dish or a drink</span>}
        <span className={own.caret} aria-hidden="true" />
      </p>
      <div className={own.keys}>
        {TV_KEYS.map((key, i) => (
          <button
            key={key}
            type="button"
            tabIndex={-1}
            data-key={i}
            className={`${own.key} ${i >= 27 ? own.keyWide : ''} ${i === at ? own.keyOn : ''}`}
            aria-label={SAY[key] ?? key}
            onClick={() => onPress(i)}
          >
            {SHOW[key] ?? key}
          </button>
        ))}
      </div>
    </div>
  )
}
