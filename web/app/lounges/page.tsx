// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lounges/page.tsx: amaraguest.com/lounges, the landing page (_home/) as it speaks
 * to them, so an advert can lead straight here.
 *
 * Never: put words here that belong in _home/words.ts.
 */
import type { Metadata } from 'next'
import { Site } from '../_home/Site'

const TITLE = 'amaraGUEST for lounges and bars'
const SAYS =
  'The AI powered system that runs a lounge or a bar from one place: the drinks on your own screens, every bottle counted in shots, and what your guests really think.'

export const metadata: Metadata = {
  title: TITLE,
  description: SAYS,
  openGraph: { title: TITLE, description: SAYS, type: 'website', siteName: 'amaraGUEST' },
}

export default function Page() {
  return <Site kind="lounge" />
}
