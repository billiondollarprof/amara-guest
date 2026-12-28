// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * remote.ts: the TV remote, read as keys. The arrows move
 * across a grid of tiles, OK presses, Back goes back.
 *
 * Why: a guest works the Concierge from the bed with the remote alone
 * (Play Store rule: everything usable with the arrows, Back returns;
 * TV-APP.md section 2). An Android TV browser sends the arrows as
 * ArrowUp and so on, OK as Enter, and Back as Escape, Backspace, GoBack
 * or BrowserBack depending on the TV.
 *
 * Never: wrap from the last tile to the first (a guest loses their place).
 */

export function isOk(key: string): boolean {
  return key === 'Enter' || key === ' ' || key === 'Select'
}

export function isBack(key: string): boolean {
  return key === 'Escape' || key === 'Backspace' || key === 'GoBack' || key === 'BrowserBack'
}

export function isArrow(key: string): boolean {
  return key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight'
}

// A press the guest means for us: every button but the sound, the power and
// the keys a browser keeps for itself.
export function isPress(key: string): boolean {
  return !/^(Audio|Media|Volume|Power|Wake|Sleep|Standby|Brightness|Launch|Home|Shift|Control|Alt|Meta|Tab|CapsLock|F\d+$|Unidentified)/.test(
    key,
  )
}

// The tile an arrow lands on, in a grid of `count` tiles, `cols` wide.
// Down from the last row's gap stays put; left and right stay in the row.
export function gridMove(at: number, key: string, count: number, cols: number): number {
  if (count <= 0) return 0
  const col = at % cols
  if (key === 'ArrowLeft') return col > 0 ? at - 1 : at
  if (key === 'ArrowRight') return col < cols - 1 && at + 1 < count ? at + 1 : at
  if (key === 'ArrowUp') return at - cols >= 0 ? at - cols : at
  if (key === 'ArrowDown') return at + cols < count ? at + cols : at
  return at
}

// ===== The on screen keyboard (BOOKINGS-AND-BILLS.md section 11) ==============
// For a TV whose own keyboard does not appear: three rows of nine (a to z,
// then a space), and a last row of three wide keys under them, each as wide
// as three letters: Delete, Clear and Done.
export const TV_KEYS: readonly string[] = [
  ...'abcdefghijklmnopqrstuvwxyz'.split(''),
  ' ',
  'Delete',
  'Clear',
  'Done',
]
const KEY_COLS = 9
const WIDE = 27

// Where an arrow moves on that keyboard. Left and right stay in the row; up
// from the top row and down from the wide keys stay put.
export function keyboardMove(at: number, key: string): number {
  if (at >= WIDE) {
    const k = at - WIDE
    if (key === 'ArrowLeft') return WIDE + Math.max(0, k - 1)
    if (key === 'ArrowRight') return WIDE + Math.min(2, k + 1)
    // Up lands on the middle letter above the wide key.
    if (key === 'ArrowUp') return 18 + k * 3 + 1
    return at
  }
  const row = Math.floor(at / KEY_COLS)
  const col = at % KEY_COLS
  if (key === 'ArrowLeft') return row * KEY_COLS + Math.max(0, col - 1)
  if (key === 'ArrowRight') return row * KEY_COLS + Math.min(KEY_COLS - 1, col + 1)
  if (key === 'ArrowUp') return row === 0 ? at : at - KEY_COLS
  if (key === 'ArrowDown') return row === 2 ? WIDE + Math.floor(col / 3) : at + KEY_COLS
  return at
}

// What pressing OK on a key does to the words typed so far.
export function keyboardType(typed: string, key: string): string {
  if (key === 'Delete') return typed.slice(0, -1)
  if (key === 'Clear') return ''
  if (key === 'Done') return typed
  if (typed.length >= 40) return typed
  // No space at the start, and never two side by side.
  if (key === ' ' && (typed === '' || typed.endsWith(' '))) return typed
  return typed + key
}
