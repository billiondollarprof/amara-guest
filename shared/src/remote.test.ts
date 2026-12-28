// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
import { describe, expect, it } from 'vitest'
import { gridMove, isBack, isOk, isPress, keyboardMove, keyboardType, TV_KEYS } from './remote'

describe('the remote on the Concierge grid', () => {
  it('moves across a grid of 10 tiles, 4 wide, and never wraps', () => {
    expect(gridMove(0, 'ArrowRight', 10, 4)).toBe(1)
    expect(gridMove(3, 'ArrowRight', 10, 4)).toBe(3)
    expect(gridMove(4, 'ArrowLeft', 10, 4)).toBe(4)
    expect(gridMove(1, 'ArrowDown', 10, 4)).toBe(5)
    expect(gridMove(7, 'ArrowDown', 10, 4)).toBe(7)
    expect(gridMove(9, 'ArrowRight', 10, 4)).toBe(9)
    expect(gridMove(5, 'ArrowUp', 10, 4)).toBe(1)
    expect(gridMove(1, 'ArrowUp', 10, 4)).toBe(1)
    expect(gridMove(0, 'ArrowDown', 0, 4)).toBe(0)
  })
  it('knows OK and every kind of Back', () => {
    expect(isOk('Enter')).toBe(true)
    expect(isOk('a')).toBe(false)
    for (const k of ['Escape', 'Backspace', 'GoBack', 'BrowserBack']) expect(isBack(k)).toBe(true)
  })
})

describe('a press meant for us', () => {
  it('is any button but the sound, the power and the browser’s own keys', () => {
    for (const k of ['Enter', 'ArrowUp', 'GoBack', 'ColorF0Red', '5', 'ContextMenu'])
      expect(isPress(k), k).toBe(true)
    for (const k of ['AudioVolumeUp', 'AudioVolumeMute', 'Power', 'MediaPlay', 'Tab', 'F5'])
      expect(isPress(k), k).toBe(false)
  })
})

describe('the on screen keyboard', () => {
  it('has a to z, a space, then Delete, Clear and Done', () => {
    expect(TV_KEYS).toHaveLength(30)
    expect(TV_KEYS[0]).toBe('a')
    expect(TV_KEYS[26]).toBe(' ')
    expect(TV_KEYS.slice(27)).toEqual(['Delete', 'Clear', 'Done'])
  })

  it('moves within rows, and between the letters and the wide keys', () => {
    expect(keyboardMove(0, 'ArrowLeft')).toBe(0)
    expect(keyboardMove(0, 'ArrowUp')).toBe(0)
    expect(keyboardMove(8, 'ArrowRight')).toBe(8)
    expect(keyboardMove(4, 'ArrowDown')).toBe(13)
    expect(keyboardMove(22, 'ArrowDown')).toBe(28)
    expect(keyboardMove(26, 'ArrowDown')).toBe(29)
    expect(keyboardMove(29, 'ArrowRight')).toBe(29)
    expect(keyboardMove(27, 'ArrowLeft')).toBe(27)
    expect(keyboardMove(28, 'ArrowUp')).toBe(22)
    expect(keyboardMove(28, 'ArrowDown')).toBe(28)
  })

  it('types, deletes and clears, tidily', () => {
    expect(keyboardType('jol', 'l')).toBe('joll')
    expect(keyboardType('joll', 'Delete')).toBe('jol')
    expect(keyboardType('', 'Delete')).toBe('')
    expect(keyboardType('jol', 'Clear')).toBe('')
    expect(keyboardType('', ' ')).toBe('')
    expect(keyboardType('ofada ', ' ')).toBe('ofada ')
    expect(keyboardType('x'.repeat(40), 'y')).toHaveLength(40)
    expect(keyboardType('rice', 'Done')).toBe('rice')
  })
})
