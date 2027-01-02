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
import { Bottle } from './Bottle'
import { Demo } from './Demo'
import { pageFonts } from './fonts'
import { Foot } from './Foot'
import { Hero } from './Hero'
import { House } from './House'
import { Keep } from './Keep'
import { Listen } from './Listen'
import { useReveals } from './motion'
import { PlaceProvider } from './place'
import { Table } from './Table'
import frame from './frame.module.css'

export function Site() {
  const page = useRef<HTMLDivElement>(null)
  useReveals(page)
  return (
    <PlaceProvider>
      <div ref={page} className={`${frame.page} ${pageFonts}`}>
        <Bar />
        <main>
          <Hero />
          <Ask />
          <House />
          <Bottle />
          <Listen />
          <Table />
          <Keep />
          <Demo />
        </main>
        <Foot />
      </div>
    </PlaceProvider>
  )
}
