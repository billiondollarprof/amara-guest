// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/fonts.ts: the two typefaces of the TV's welcome, for the TV drawn on
 * the landing page, and the slanted Playfair for a gold word in a heading.
 *
 * Why: the screen a visitor sees here is the one a guest gets, so it is set in
 * the same letters (tv/fonts.ts).
 *
 * Never: use the TV's two outside the picture of a TV. The page is Playfair and
 * Plus Jakarta Sans.
 */
import { Cinzel, Cormorant_Garamond, Playfair_Display } from 'next/font/google'

const serif = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600'],
  style: ['normal', 'italic'],
  variable: '--tv-serif',
})
const caps = Cinzel({ subsets: ['latin'], weight: '400', variable: '--tv-caps' })

const slanted = Playfair_Display({ subsets: ['latin'], style: 'italic', variable: '--font-slant' })

export const pageFonts = `${serif.variable} ${caps.variable} ${slanted.variable}`
