// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * page.tsx: amaraguest.com, the landing page (_home/).
 *
 * Why: the address sells the platform; the app itself is at
 * app.amaraguest.com (Anthony, 2027-01-02).
 *
 * Never: claim a hotel, a number or a result we do not have.
 */
import type { Metadata } from 'next'
import { Site } from './_home/Site'

const SAYS =
  'The AI powered system that runs a hotel or restaurant from one place, and welcomes every guest by name on the TV in their room.'

export const metadata: Metadata = {
  title: 'amaraGUEST',
  description: SAYS,
  openGraph: { title: 'amaraGUEST', description: SAYS, type: 'website', siteName: 'amaraGUEST' },
}

export default function Home() {
  return <Site kind="hotel" />
}
