// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/_order/Menu.tsx: one department's menu on the guest's phone. Dishes by
 * section with their prices, a search, plus and minus, and Send order at
 * the bottom with the total added up.
 *
 * Why: BOOKINGS-AND-BILLS.md section 9: "ordering on the phone is the same
 * menus, sent to the same departments". What was chosen stays when sending
 * fails, so a weak network costs the guest nothing.
 *
 * Never: send a price or a name (the database takes both from the menu);
 * send twice for two taps.
 */
'use client'

import { useRef, useState } from 'react'
import { closeDishes, findDishes, formatPrice } from '@amara/shared'
import type { MenuDish } from '../../../lib/concierge/offer'
import type { Sent } from './talk'
import styles from './order.module.css'

const MOST = 20
const MOST_DISHES = 20

export function Menu({
  dishes,
  place,
  room,
  currency,
  waiting,
  onSend,
  onDone,
}: {
  dishes: MenuDish[]
  place: string
  room: string
  currency: string
  // "Asked at 9:12 pm" while this department still has an order to bring.
  waiting: string | null
  onSend: (items: { dish: string; qty: number }[]) => Promise<Sent>
  onDone: () => void
}) {
  const [count, setCount] = useState<Record<string, number>>({})
  const [typed, setTyped] = useState('')
  const [sending, setSending] = useState(false)
  const [note, setNote] = useState<Sent | null>(null)
  // What was sent, kept as it was, to show back to the guest.
  const [order, setOrder] = useState<{ lines: string[]; total: number } | null>(null)
  // True from the first tap, before the screen redraws.
  const inFlight = useRef(false)

  const found = typed.trim() ? findDishes(dishes, typed) : dishes
  const close = found.length === 0 ? closeDishes(dishes, typed) : []
  const shown = found.length > 0 ? found : close
  const items = dishes
    .filter((d) => (count[d.id] ?? 0) > 0)
    .map((d) => ({ dish: d.id, qty: count[d.id] ?? 0 }))
  const total = dishes.reduce((sum, d) => sum + d.priceMinor * (count[d.id] ?? 0), 0)
  const change = (id: string, by: number) => {
    setNote(null)
    setCount((now) => ({ ...now, [id]: Math.max(0, Math.min(MOST, (now[id] ?? 0) + by)) }))
  }
  const send = async () => {
    if (inFlight.current || items.length === 0) return
    inFlight.current = true
    setSending(true)
    const sent = await onSend(items)
    inFlight.current = false
    setSending(false)
    setNote(sent)
    if (!sent.ok) return
    setOrder({
      lines: dishes.filter((d) => count[d.id]).map((d) => `${count[d.id]} × ${d.name}`),
      total,
    })
    window.scrollTo(0, 0)
  }

  // Sent: the order itself, so nobody wonders and sends it again.
  if (order && note)
    return (
      <section className={styles.sent}>
        <h1 className={styles.title}>Order sent</h1>
        <p role="status">{note.words}</p>
        <ul>
          {order.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className={styles.sum}>
          <span>To room {room}, on your bill</span>
          <strong>{formatPrice(order.total, currency)}</strong>
        </p>
        <button type="button" className={styles.yes} onClick={onDone}>
          Done
        </button>
      </section>
    )

  return (
    <>
      <h1 className={styles.title}>{place}</h1>
      {waiting && !note && <p className={styles.waiting}>{waiting}</p>}
      <input
        type="search"
        className={styles.search}
        value={typed}
        placeholder="Search the menu"
        aria-label="Search the menu"
        autoComplete="off"
        maxLength={40}
        onChange={(e) => setTyped(e.target.value)}
      />
      {found.length === 0 && (
        <p className={styles.line}>
          {close.length > 0
            ? `“${typed.trim()}” is not on the menu, but you might like one of these.`
            : `Nothing on the menu matches “${typed.trim()}”.`}
        </p>
      )}
      <ul className={styles.dishes}>
        {shown.map((d, i) => {
          const n = count[d.id] ?? 0
          return (
            <li key={d.id}>
              {(i === 0 || shown[i - 1]?.section !== d.section) && (
                <h2 className={styles.section}>{d.section}</h2>
              )}
              <div className={`${styles.dish} ${n > 0 ? styles.chosen : ''}`}>
                <span className={styles.words}>
                  <span className={styles.dishName}>{d.name}</span>
                  <span className={styles.price}>{formatPrice(d.priceMinor, currency)}</span>
                </span>
                <span className={styles.count}>
                  {n > 0 && (
                    <>
                      <button
                        type="button"
                        className={styles.step}
                        aria-label={`One less ${d.name}`}
                        disabled={sending}
                        onClick={() => change(d.id, -1)}
                      >
                        −
                      </button>
                      <span className={styles.n}>{n}</span>
                    </>
                  )}
                  <button
                    type="button"
                    className={styles.step}
                    aria-label={`One more ${d.name}`}
                    disabled={sending || n >= MOST || (n === 0 && items.length >= MOST_DISHES)}
                    onClick={() => change(d.id, 1)}
                  >
                    +
                  </button>
                </span>
              </div>
            </li>
          )
        })}
      </ul>
      <div className={styles.bar}>
        <p className={note ? styles.sorry : styles.where} role="status">
          {note?.words ?? `To room ${room}, on your bill`}
        </p>
        <button
          type="button"
          className={styles.send}
          disabled={items.length === 0 || sending}
          onClick={() => void send()}
        >
          <span>{sending ? 'Sending' : 'Send order'}</span>
          <span>{formatPrice(total, currency)}</span>
        </button>
      </div>
    </>
  )
}
