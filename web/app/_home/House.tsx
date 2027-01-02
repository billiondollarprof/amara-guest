// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/House.tsx: the whole system. The real staff app, on a computer with a
 * phone in front, rises and turns to face the visitor as they scroll; then
 * everything it runs, line by line, each lit as it is reached.
 *
 * The pictures are our own screens with made up guests (scripts/screens).
 *
 * Never: list a thing that is not part of the system (docs/product/PLAN.md).
 */
'use client'

import { useEffect, useRef } from 'react'
import { onScroll, useScene } from './motion'
import { usePlace } from './place'
import { Name } from './Name'
import frame from './frame.module.css'
import styles from './house.module.css'

const RUNS = [
  ['Front desk', 'Bookings, Check-Ins and check out. Who is in which room, and who pays today.'],
  ['Bills', 'Rooms, meals and extras on one bill, with discounts and an itemised receipt.'],
  ['Kitchen and bar', 'Orders arrive by room, in order, each one followed until it is served.'],
  ['Housekeeping', 'Towels, cleaning and laundry, each request ticked off when it is done.'],
  ['Gold List', 'Guests who keep coming back. From their third stay, the TV welcomes them home.'],
  ['Your team', 'Each person opens the work of their own job and nothing else.'],
] as const

export function House() {
  const { name } = usePlace()
  const turn = useScene<HTMLDivElement>(0.12)
  const list = useRef<HTMLOListElement>(null)
  // The line nearest the middle of the screen is lit.
  useEffect(
    () =>
      onScroll(() => {
        const rows = [...(list.current?.children ?? [])]
        const middle = innerHeight * 0.56
        rows.forEach((row) => {
          const box = row.getBoundingClientRect()
          row.toggleAttribute('data-lit', box.top < middle)
        })
      }),
    [],
  )
  return (
    <section className={styles.house} id="system">
      <div className={styles.head}>
        <h2 data-r>
          One place for <em>the whole house.</em>
        </h2>
        <p className={frame.lead} data-r>
          The front desk, the kitchen and the storeroom all work in <Name />. So what one person
          does, the next person already knows.
        </p>
      </div>
      <div ref={turn} className={styles.scene}>
        <div className={styles.desk}>
          <span className={styles.place}>{name}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/img/home/app-desk.webp"
            width={2200}
            height={1375}
            loading="lazy"
            alt="Home in amaraGUEST on a computer: four big buttons, guests in house, rooms free and this week's arrivals"
          />
        </div>
        <div className={styles.phone}>
          <span className={styles.place}>{name}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/img/home/app-phone.webp"
            width={780}
            height={1600}
            loading="lazy"
            alt="Requests on the front desk phone: a wake up call, a taxi and fresh towels"
          />
        </div>
      </div>
      <ol ref={list} className={styles.runs}>
        {RUNS.map(([what, how]) => (
          <li key={what}>
            <h3>{what}</h3>
            <p>{how}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
