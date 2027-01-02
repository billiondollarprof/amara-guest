// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Cards.tsx: the hand of three cards in the restaurant. Scrolling turns
 * them one at a time; a finger or the mouse can turn them too, and so can the
 * three dots under them.
 *
 * Why: Anthony, 2027-01-02: "the next card ... should come forward, like see me",
 * "they should be able to scroll left, right to read all the card", and after
 * that "they will not have to be scrolling through it again".
 *
 * How: which card is in front is only ever where the page is (Night.tsx). A
 * swipe moves the page, so somebody who swiped to the last card is already at
 * the end of the cards, in both directions.
 *
 * Never: keep a second count of the cards here.
 */
'use client'

import { useRef, type PointerEvent } from 'react'
import { LogoMark } from '@/lib/brand/Logo'
import { usePlace } from './place'
import cards from './cards.module.css'

const TONIGHT = ['Grilled sea bass', 'Jollof rice', 'Ribeye steak', 'Warm chocolate cake'] as const
const DRINKS = [
  'Red wine by the glass',
  'Chapman',
  'Whisky by the shot',
  'Fresh orange juice',
] as const
const OPINION = ['The food', 'The service', 'The atmosphere', 'Only the team reads it'] as const

export function Cards({
  front,
  turnTo,
  rest,
}: {
  /** The card in front, 0 to 2. */
  front: number
  /** Move the page to where the cards stand so: 0 to 2, and between. */
  turnTo: (turn: number) => void
  /** Bring one card to the front, slowly. */
  rest: (card: number) => void
}) {
  const { typed, name } = usePlace()
  const place = typed.trim() ? name : 'Your Restaurant'
  const hand = [
    [place, 'On the menu tonight', TONIGHT],
    [place, 'From the bar', DRINKS],
    ['Private Opinions', 'How was your dinner?', OPINION],
  ] as const
  const drag = useRef({ x: 0, y: 0, from: 0, by: 0, on: false, moved: false })

  const down = (e: PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, from: front, by: 0, on: true, moved: false }
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d.on) return
    const dx = e.clientX - d.x
    if (!d.moved) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - d.y)) return
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    d.by = -dx / (e.currentTarget.offsetWidth * 0.8)
    turnTo(d.from + d.by)
  }
  const up = () => {
    const d = drag.current
    if (d.on && d.moved) {
      // A short swipe is enough to turn one card.
      const by =
        Math.abs(d.by) < 0.15 ? 0 : Math.sign(d.by) * Math.max(1, Math.round(Math.abs(d.by)))
      rest(Math.min(2, Math.max(0, d.from + by)))
    }
    d.on = false
  }

  return (
    <div className={cards.hand}>
      <div
        className={cards.fan}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        {hand.map(([small, title, lines], i) => (
          <div
            key={title}
            className={cards.card}
            data-front={front === i || undefined}
            onClick={() => !drag.current.moved && front !== i && rest(i)}
          >
            <i className={cards.back} aria-hidden="true">
              <LogoMark size={64} />
            </i>
            <div>
              <p className={cards.small}>{small}</p>
              <p className={cards.title}>{title}</p>
              <ul>
                {lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
      <div className={cards.dots} role="group" aria-label="The three cards">
        {hand.map(([, title], i) => (
          <button
            key={title}
            type="button"
            aria-label={title}
            aria-pressed={front === i}
            onClick={() => rest(i)}
          />
        ))}
      </div>
    </div>
  )
}
