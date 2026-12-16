// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/MenuPanel.tsx: one department's menu on a room's TV (the
 * kitchen's or the bar's, HOTEL-OPS.md item 4, BOOKINGS-AND-BILLS.md section
 * 5). Its name and the number to dial for it at the top, then its dishes
 * with their prices, by section. With the remote:
 * up and down move, right (or OK) adds one, left takes one away, and OK on
 * "Send order" sends it to that department. The total is added up as you go.
 *
 * Why: Anthony, 2026-12-16: "the kitchen menu on the TV", ordering sends to
 * the kitchen. The kitchen sees the order ticked already when it sends the
 * food up (lib/requests/ServeWindow.tsx), and the menu's price goes on the
 * bill then, not before.
 *
 * Never: let the guest type; send a price or a name (only dish ids and
 * counts go, and the database takes the price from the menu); offer a dish
 * the database did not (sold out, no price, another hotel's).
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import { formatPrice, isArrow, isOk } from '@amara/shared'
import type { MenuDish } from './talk'
import styles from './concierge.module.css'
import own from './menu.module.css'

const MOST = 20

type Props = {
  dishes: MenuDish[]
  // The department's own name, as the hotel set it: "Pool Bar".
  place: string
  currency: string
  sending: boolean
  dial: string | null
  onSend: (items: { dish: string; qty: number }[]) => void
}

export function MenuPanel({ dishes, place, currency, sending, dial, onSend }: Props) {
  // Where the remote is: a dish, or the last place, Send order.
  const [at, setAt] = useState(0)
  const [count, setCount] = useState<Map<string, number>>(new Map())
  const list = useRef<HTMLDivElement>(null)
  const sendAt = dishes.length

  const total = dishes.reduce((sum, d) => sum + d.priceMinor * (count.get(d.id) ?? 0), 0)
  const items = dishes
    .filter((d) => (count.get(d.id) ?? 0) > 0)
    .map((d) => ({ dish: d.id, qty: count.get(d.id) ?? 0 }))

  const change = (id: string, by: number) =>
    setCount((now) => {
      const next = new Map(now)
      const n = Math.max(0, Math.min(MOST, (now.get(id) ?? 0) + by))
      if (n === 0) next.delete(id)
      else next.set(id, n)
      return next
    })
  const send = () => {
    if (!sending && items.length > 0) onSend(items)
  }

  // ===== 1. The remote ======================================================
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isOk(e.key) && !isArrow(e.key)) return
      e.preventDefault()
      if (e.key === 'ArrowUp') return setAt((a) => Math.max(0, a - 1))
      if (e.key === 'ArrowDown') return setAt((a) => Math.min(sendAt, a + 1))
      if (at === sendAt) {
        if (isOk(e.key)) send()
        return
      }
      const dish = dishes[at]
      if (!dish) return
      if (e.key === 'ArrowLeft') change(dish.id, -1)
      else change(dish.id, 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // The place the remote is on stays in sight.
  useEffect(() => {
    const here = list.current?.querySelector<HTMLElement>(`[data-at="${at}"]`)
    here?.scrollIntoView({ block: 'nearest' })
    here?.focus({ preventScroll: true })
  }, [at])

  // ===== 2. The screen ======================================================
  return (
    <div className={`${styles.panel} ${own.menu}`} aria-label={`${place} menu`}>
      <p className={own.place}>
        <span className={own.placeName}>{place}</span>
        {dial && <span className={own.placeDial}>Dial {dial}</span>}
      </p>
      <h2 className={styles.ask}>What would you like?</h2>
      <p className={own.how}>Right adds one, left takes one away. Then Send order.</p>
      <div ref={list} className={own.list} role="list" aria-label="The menu">
        {dishes.map((d, i) => {
          const n = count.get(d.id) ?? 0
          const heading = i === 0 || dishes[i - 1]?.section !== d.section
          return (
            <div key={d.id} role="listitem" className={own.item}>
              {heading && <p className={own.section}>{d.section}</p>}
              <div
                data-at={i}
                tabIndex={-1}
                className={`${own.dish} ${i === at ? own.on : ''}`}
                aria-label={`${d.name}, ${formatPrice(d.priceMinor, currency)}${n ? `, ${n} chosen` : ''}`}
              >
                <span className={own.name}>{d.name}</span>
                <span className={own.price}>{formatPrice(d.priceMinor, currency)}</span>
                <span className={own.count}>
                  <button
                    type="button"
                    tabIndex={-1}
                    className={own.step}
                    aria-label={`One less ${d.name}`}
                    disabled={n === 0}
                    onClick={() => {
                      setAt(i)
                      change(d.id, -1)
                    }}
                  >
                    −
                  </button>
                  <span className={own.n}>{n}</span>
                  <button
                    type="button"
                    tabIndex={-1}
                    className={own.step}
                    aria-label={`One more ${d.name}`}
                    disabled={n >= MOST}
                    onClick={() => {
                      setAt(i)
                      change(d.id, 1)
                    }}
                  >
                    +
                  </button>
                </span>
              </div>
            </div>
          )
        })}
      </div>
      <button
        type="button"
        data-at={sendAt}
        className={`${own.send} ${at === sendAt ? own.on : ''}`}
        disabled={items.length === 0 || sending}
        onClick={() => {
          setAt(sendAt)
          send()
        }}
        ref={(b) => {
          // The Send row is outside the list, so it is found here too.
          if (b && at === sendAt) b.focus({ preventScroll: true })
        }}
      >
        <span>{sending ? 'Sending…' : 'Send order'}</span>
        <span className={own.total}>{formatPrice(total, currency)}</span>
      </button>
    </div>
  )
}
