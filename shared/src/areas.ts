// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * shared/areas.ts: a hotel's areas that have TVs, and the labels on its
 * pictures, which say where each one plays.
 *
 * Why: Anthony, 2026-12-30: "There should be section that says rooms on its own,
 * and there should be section that shows areas like restaurant, gym", and one
 * place where pictures are uploaded, each with its label.
 *
 * Never: be the only guard. The database holds the same lists and limits
 * (20261231090000_areas.sql, 20261231090100_picture_labels.sql).
 */

// ===== 1. Areas ==============================================================
export type AreaKind = 'restaurant' | 'bar' | 'gym' | 'cinema' | 'lobby' | 'adverts' | 'other'

// There without anybody adding them. The names are the database's own.
export const USUAL_AREAS: { kind: AreaKind; name: string }[] = [
  { kind: 'restaurant', name: 'Restaurant' },
  { kind: 'bar', name: 'Bar' },
  { kind: 'gym', name: 'Gym' },
  { kind: 'cinema', name: 'Cinema' },
  { kind: 'lobby', name: 'Lobby' },
  { kind: 'adverts', name: 'Adverts' },
]

// What its TVs show, on the area's tile.
export const AREA_SHOWS: Record<AreaKind, string> = {
  restaurant: 'Menu',
  bar: 'Drinks',
  gym: 'Pictures',
  cinema: 'Pictures',
  lobby: 'Pictures',
  adverts: 'Adverts',
  other: 'Pictures',
}

// What an area with its own name can show: "Pool bar" shows the drinks.
export const AREA_CHOICES: { value: AreaKind; label: string }[] = [
  { value: 'restaurant', label: 'The menu' },
  { value: 'bar', label: 'The drinks' },
  { value: 'other', label: 'Your pictures' },
  { value: 'adverts', label: 'Your adverts' },
]

export const TVS_IN_AN_AREA = 20

// ===== 2. The labels on pictures =============================================
export type PictureLabel =
  'rooms' | 'restaurant' | 'bar' | 'gym' | 'pool' | 'cinema' | 'lobby' | 'outside' | 'adverts'

export const PICTURE_LABELS: Record<PictureLabel, string> = {
  rooms: 'Rooms',
  restaurant: 'Restaurant',
  bar: 'Bar',
  gym: 'Gym',
  pool: 'Pool',
  cinema: 'Cinema',
  lobby: 'Lobby',
  outside: 'Outside',
  adverts: 'Adverts',
}
export const PICTURES_A_LABEL = 4

// A restaurant has no rooms, gym, pool or cinema.
export function labelsFor(kind: 'hotel' | 'restaurant'): PictureLabel[] {
  return kind === 'restaurant'
    ? ['restaurant', 'bar', 'outside', 'adverts']
    : (Object.keys(PICTURE_LABELS) as PictureLabel[])
}
