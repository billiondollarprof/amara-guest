// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * layout.tsx: the frame around every Amara Guest screen.
 *
 * Why: loads the two brand typefaces once and sets the page language and
 * title, so each screen only draws its own content.
 *
 * Never: fetch data here. Every screen loads its own.
 */
import type { Metadata, Viewport } from 'next'
import { Playfair_Display, Plus_Jakarta_Sans } from 'next/font/google'
import './globals.css'
import './looks.css'
import { LOOK_FIRST } from '@/lib/look/look'

// 1. Playfair for statements, Plus Jakarta Sans for everything else.
const serif = Playfair_Display({ subsets: ['latin'], variable: '--font-serif' })
const sans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-sans' })

// 2. What the browser and search engines see.
// The name is AmaraGuest, one word (Anthony, 2026-12-15), at amaraguest.com.
// The tab shows the AmaraGuest mark (public/favicon.ico, icon.svg).
export const metadata: Metadata = {
  title: 'AmaraGuest',
  applicationName: 'AmaraGuest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32.png', sizes: '32x32', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  manifest: '/manifest.webmanifest',
  description: 'Luxury in-room TV displays, Concierge and Private Opinions for hotels.',
}

export const viewport: Viewport = { themeColor: '#0a2e23' }

// 3. The frame itself.
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // The script below may set data-look on this tag before React wakes up.
    <html lang="en-GB" className={`${serif.variable} ${sans.variable}`} suppressHydrationWarning>
      <body>
        {/* The night look, if chosen on this device, before anything shows. */}
        <script dangerouslySetInnerHTML={{ __html: LOOK_FIRST }} />
        {children}
      </body>
    </html>
  )
}
