// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/fonts.ts: the three typefaces of Anthony's TV design (TV-APP.md
 * section 6): Cormorant Garamond for titles, Cinzel for the venue's name in
 * spaced capitals, Jost for the small words. Bundled at build time by
 * Next.js, so the TV never fetches a font from another website.
 *
 * Never: use these on the staff screens; they keep Playfair and Jakarta.
 */
import { Cinzel, Cormorant_Garamond, Jost } from 'next/font/google'

export const cormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--tv-serif',
})
export const cinzel = Cinzel({ subsets: ['latin'], weight: ['400', '500'], variable: '--tv-caps' })
export const jost = Jost({ subsets: ['latin'], weight: ['300', '400'], variable: '--tv-sans' })

// The three as one class name, for the outermost element of a TV screen.
export const tvFonts = `${cormorant.variable} ${cinzel.variable} ${jost.variable}`
