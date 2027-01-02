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

export function House() {
  const { name, words, kind } = usePlace()
  const desk = kind === 'hotel' ? 'app-desk' : 'app-floor'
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
          {words.system.title[0]} <em>{words.system.title[1]}</em>
        </h2>
        <p className={frame.lead} data-r>
          {words.system.who} all work in <Name />. So what one person does, the next person already
          knows.
        </p>
      </div>
      <div ref={turn} className={styles.scene}>
        <div className={styles.desk}>
          <span className={styles.place}>{name}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/img/home/${desk}.webp`}
            width={2200}
            height={1375}
            loading="lazy"
            alt={`Home in amaraGUEST on a computer: big buttons for the daily work${kind === 'hotel' ? ", guests in house, rooms free and this week's arrivals" : ' and how the menu and the screens stand'}`}
          />
        </div>
        <div className={styles.phone}>
          <span className={styles.place}>{name}</span>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`/img/home/${words.system.phone}.webp`}
            width={780}
            height={1600}
            loading="lazy"
            alt={words.system.phoneSays}
          />
        </div>
      </div>
      <ol ref={list} className={styles.runs}>
        {words.runs.map(([what, how], i) => (
          <li key={i}>
            <h3>{what}</h3>
            <p>{how}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}
