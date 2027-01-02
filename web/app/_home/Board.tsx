// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Board.tsx: a restaurant's or a lounge's own screen, at whatever size it
 * is given: the menu, the menu with one dish gone, and the thank you.
 *
 * The code on it opens this page, so a visitor who scans it lands somewhere true.
 *
 * It shows what the real one does (tv/RestaurantShow.tsx): the name, the dishes,
 * a sold out dish leaves, and from time to time the room is thanked and asked
 * for their Private Opinions.
 *
 * Never: name a guest here, for the real screen in a restaurant never does.
 */
'use client'

import { useEffect, useRef, type CSSProperties } from 'react'
import { SITE } from '@amara/shared'
import { Qr } from '../tv/Qr'
import { startRibbons } from '../tv/ribbons'
import { usePlace } from './place'
import styles from './board.module.css'

// The one that is finished: jollof rice, or the cognac.
const LAST = 1

export function Board({ turn, party }: { turn: number; party: number }) {
  const { name, words } = usePlace()
  const list = words[words.first]
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!party || !canvas.current) return
    return startRibbons(canvas.current, 30, 3)
  }, [party])
  return (
    <div className={styles.board} data-first={!party || undefined}>
      <span className={styles.light} />
      <canvas ref={canvas} className={styles.ribbons} aria-hidden="true" />
      <span
        className={styles.venue}
        style={{ '--long': Math.max(name.length, 16) } as CSSProperties}
      >
        {name}
      </span>
      {turn === 3 ? (
        <span className={styles.thanks}>
          <span>
            <b>Thank you for being here.</b>
            <span>Scan and tell us privately how it was. Only our team reads it.</span>
            <i>Private Opinions</i>
          </span>
          <span className={styles.code}>
            <Qr value={SITE + words.path} label="An example of the code guests scan" />
          </span>
        </span>
      ) : (
        <span className={styles.tonight}>
          <b>
            {words.first === 'menu' ? 'On the menu' : 'From the bar'} <em>tonight</em>
          </b>
          <span className={styles.list}>
            {list.map((dish, i) => (
              <span
                key={dish}
                className={styles.dish}
                data-gone={(turn === 2 && i === LAST) || undefined}
                aria-hidden={(turn === 2 && i === LAST) || undefined}
                style={{ '--n': i } as CSSProperties}
              >
                <span>{dish}</span>
              </span>
            ))}
          </span>
        </span>
      )}
    </div>
  )
}
