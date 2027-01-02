// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * restaurants/page.tsx: amaraguest.com/restaurants, the landing page (_home/) as it speaks
 * to them, so an advert can lead straight here.
 *
 * Never: put words here that belong in _home/words.ts.
 */
import type { Metadata } from 'next'
import { Site } from '../_home/Site'

const TITLE = 'amaraGUEST for restaurants'
const SAYS =
  'The AI powered system that runs a restaurant from one place: the menu on your own screens, every order, every bottle, and what your guests really think.'

export const metadata: Metadata = {
  title: TITLE,
  description: SAYS,
  openGraph: { title: TITLE, description: SAYS, type: 'website', siteName: 'amaraGUEST' },
}

export default function Page() {
  return <Site kind="restaurant" />
}
