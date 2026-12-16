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
