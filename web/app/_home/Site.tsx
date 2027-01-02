// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Site.tsx: the landing page put together, in the order it is told.
 *
 * Why: one place shows the whole story (docs/product/LANDING.md).
 *
 * Never: claim a hotel, a number or a result we do not have.
 */
'use client'

import { useRef } from 'react'
import { Ask } from './Ask'
import { Bar } from './Bar'
import { Contact } from './Contact'
import { pageFonts } from './fonts'
import { Foot } from './Foot'
import { Hero } from './Hero'
import { House } from './House'
import { Keep } from './Keep'
import { Listen } from './Listen'
import { useReveals } from './motion'
import { Night } from './Night'
import { PlaceProvider, usePlace } from './place'
import type { Kind } from './words'
import frame from './frame.module.css'

// A hotel hears about its guests first. A restaurant and a lounge hear about the
// bar and the menu first.
function Middle() {
  const night = <Night key="night" />
  const ask = <Ask key="ask" />
  const house = <House key="house" />
  return usePlace().kind === 'hotel' ? [ask, house, night] : [night, ask, house]
}

export function Site({ kind }: { kind: Kind }) {
  const page = useRef<HTMLDivElement>(null)
  useReveals(page)
  return (
    <PlaceProvider start={kind}>
      <div ref={page} className={`${frame.page} ${pageFonts}`}>
        <Bar />
        <main>
          <Hero />
          <Middle />
          <Listen />
          <Keep />
          <Contact />
        </main>
        <Foot />
      </div>
    </PlaceProvider>
  )
}
