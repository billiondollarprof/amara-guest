// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/slides.ts: the pictures a TV plays, a venue's own or Amara's until it has
 * some, and where a TV's QR code leads. Shared by every kind of TV.
 *
 * Never: claim something about the hotel over one of Amara's pictures (no "our
 * pool" over a pool it may not have), or put a price on one of our dishes.
 */
import { guestAddress, type PictureLabel } from '@amara/shared'

export type TvPhoto = { key: string; title: string | null; label?: PictureLabel | null }
export type Slide = { picture: string; eyebrow: string; title: string }

export const DEFAULT_SLIDES: Slide[] = [
  { picture: '/img/arrival.webp', eyebrow: 'Welcome', title: 'Make yourself at home' },
  { picture: '/img/lamp.webp', eyebrow: 'Rest', title: 'Take your time' },
  { picture: '/img/reception.webp', eyebrow: 'At your service', title: 'We are here for you' },
]

export const DINING = '/img/dining.webp'
// A restaurant or a bar with no menu yet. Real food, no name and no price, so
// nobody orders what the kitchen does not have.
export const DEFAULT_FOOD: Slide[] = [
  { picture: DINING, eyebrow: 'At the table', title: 'Good food, good company' },
]

// Behind the welcome and the hotel's name: the hotel's own first picture, or
// a hotel at dusk with no name on it.
export const DEFAULT_BACKDROP = '/img/hotel-dusk.webp'
export const photoOf = (key: string) => `/api/photos/${key}`
export const backdrop = (photos: { key: string }[] = []): string =>
  photos[0] ? photoOf(photos[0].key) : DEFAULT_BACKDROP

export const ownSlides = (photos: TvPhoto[]): Slide[] =>
  photos.map((p) => ({ picture: photoOf(p.key), eyebrow: '', title: p.title ?? '' }))

// Where the QR code leads: Private Opinions on the guest's phone (PLAN.md
// section 3, BUILD 4.1), with this screen's or stay's code, so the opinion
// reaches the right place. Without a code the page says the link closed.
export const OPINIONS_PATH = '/o/'
export function opinionsAddress(here: string, code: string | null | undefined): string {
  const origin = guestAddress(here)
  return code && /^[0-9a-f]{32}$/.test(code)
    ? `${origin}${OPINIONS_PATH}?c=${code}`
    : `${origin}${OPINIONS_PATH}`
}
