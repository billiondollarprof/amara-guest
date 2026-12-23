// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu.ts: a restaurant's prices and sections, the same on the staff screen
 * and on the TV.
 *
 * Why: a price is kept in the smallest unit (kobo for naira), so it never
 * rounds. Staff type "4,500" or "4500.50"; the TV shows "₦4,500". One place
 * turns one into the other, tested on its own (menu.test.ts).
 *
 * Never: guess a price from text that is not clearly a number.
 */

// ===== 1. The sections a new menu starts with =================================
// Offered as buttons (pick, never type). "Other" adds any section.
export const USUAL_SECTIONS = ['Starters', 'Soups', 'Mains', 'Grills', 'Desserts', 'Drinks']

// ===== 2. Typed price to the smallest unit ===================================
// "4,500" -> 450000. "4500.5" -> 450050. "" -> null (no price shown).
// Returns a sentence in plain words when it cannot.
export function parsePrice(typed: string): number | null | string {
  const tidy = typed.replace(/[\s,₦]/g, '').replace(/^NGN/i, '')
  if (tidy === '') return null
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(tidy)) return 'Please type the price as a number, such as 4500.'
  const [whole = '0', part = ''] = tidy.split('.')
  return Number(whole) * 100 + Number(part.padEnd(2, '0'))
}

// ===== 3. The smallest unit to words on a screen ==============================
const SYMBOLS: Record<string, string> = { NGN: '₦', USD: '$', GBP: '£', EUR: '€', GHS: 'GH₵' }

// "₦" for NGN; the three letters and a space for money without a symbol here.
export function currencySymbol(currency = 'NGN'): string {
  return SYMBOLS[currency] ?? `${currency} `
}

export function formatPrice(minor: number | null, currency = 'NGN'): string {
  if (minor === null || !Number.isFinite(minor)) return ''
  const symbol = currencySymbol(currency)
  const whole = Math.floor(minor / 100).toLocaleString('en-GB')
  const part = minor % 100
  return `${symbol}${whole}${part ? `.${String(part).padStart(2, '0')}` : ''}`
}

// The minor amount back to what staff typed, for editing: 450050 -> "4500.50".
export function priceForEditing(minor: number | null): string {
  if (minor === null) return ''
  const part = minor % 100
  return `${Math.floor(minor / 100)}${part ? `.${String(part).padStart(2, '0')}` : ''}`
}

// "695700" as "695,700": a missing nought is easier to see. parsePrice reads
// it back with the commas in.
export function withCommas(typed: string): string {
  const [whole = '', part] = typed.split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',')
  return part === undefined ? grouped : `${grouped}.${part}`
}

// ===== 4. How often the TV says thank you =====================================
export const THANK_YOU_CHOICES = [30, 60, 120, 180]
export const THANK_YOU_MIN = 15
export const THANK_YOU_MAX = 720

export function everyWords(minutes: number): string {
  if (minutes === 60) return 'Every hour'
  if (minutes % 60 === 0) return `Every ${minutes / 60} hours`
  return `Every ${minutes} minutes`
}

// ===== 5. The order sections show in ==========================================
// The usual sections in the order a meal goes (starters before desserts),
// then any others in A to Z. The staff screen and the TV both use this, so
// the menu reads the same on both.
export function sortSections(sections: string[]): string[] {
  const unique = [...new Set(sections)]
  const place = (s: string) => {
    const i = USUAL_SECTIONS.findIndex((u) => u.toLowerCase() === s.toLowerCase())
    return i === -1 ? USUAL_SECTIONS.length : i
  }
  return unique.sort((a, b) => place(a) - place(b) || a.localeCompare(b, 'en'))
}

// ===== Finding a dish as you type ============================================
// "jol" finds "Jollof rice"; "rice chick" finds "Jollof rice and chicken"
// (every word typed starts a word of the dish, its section or its line);
// "creme" finds "Crème brûlée". Nothing typed: everything.
export type Findable = { name: string; section: string; note?: string | null }

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function findDishes<T extends Findable>(dishes: readonly T[], typed: string): T[] {
  const asked = plain(typed)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  if (asked.length === 0) return [...dishes]
  return dishes.filter((d) => {
    const words = plain(`${d.name} ${d.section} ${d.note ?? ''}`).split(/[^a-z0-9]+/)
    return asked.every((a) => words.some((w) => w.startsWith(a)))
  })
}
