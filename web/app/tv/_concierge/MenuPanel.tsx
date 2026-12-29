// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/MenuPanel.tsx: one department's menu on a room's TV (the
 * kitchen's or the bar's, HOTEL-OPS.md item 4, BOOKINGS-AND-BILLS.md section
 * 5). Its name and the number to dial for it at the top, with a small
 * search box in the corner, then its dishes with their prices, by section.
 * With the remote: up and down move, right (or OK) adds one, left takes one
 * away, and OK on "Send order" sends it to that department. The total is
 * added up as you go.
 *
 * Search (BOOKINGS-AND-BILLS.md section 11): up from the first dish reaches
 * the box. OK there hands it to the TV's own keyboard, and a small note
 * points at the keyboard icon beside it ("No keyboard? Use this one"); OK
 * on the icon opens ours (TvKeyboard.tsx). The list narrows as letters are
 * added; with nothing matching it offers what is close (shared/dish-kinds).
 * Down or OK leaves the box for the first dish; Back leaves it. While the
 * guest types, the Concierge leaves the keys to this panel
 * (body[data-tv-typing]), so Backspace deletes a letter instead of closing.
 *
 * Why: Anthony, 2026-12-16: "the kitchen menu on the TV", ordering sends to
 * the kitchen. The kitchen sees the order ticked already when it sends the
 * food up (lib/requests/ServeWindow.tsx), and the menu's price goes on the
 * bill then, not before.
 *
 * Never: let the guest type anything but a search; send a price or a name (only dish ids and
 * counts go, and the database takes the price from the menu); offer a dish
 * the database did not (sold out, no price, another hotel's).
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import {
  closeDishes,
  findDishes,
  formatPrice,
  isArrow,
  isBack,
  isOk,
  keyboardMove,
  keyboardType,
  TV_KEYS,
} from '@amara/shared'
import type { MenuDish } from '../../../lib/concierge/offer'
import { TvKeyboard } from './TvKeyboard'
import styles from './concierge.module.css'
import own from './menu.module.css'

const MOST = 20
// Places above the dishes: the search box and the keyboard icon.
const SEARCH = -1
const ICON = -2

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
  // Where the remote is: the search box, its icon, a dish, or Send order.
  const [at, setAt] = useState(0)
  const [count, setCount] = useState<Map<string, number>>(new Map())
  const [typed, setTyped] = useState('')
  // The TV's keyboard has the box; our keyboard is open (and on which key).
  const [inBox, setInBox] = useState(false)
  const [keys, setKeys] = useState<number | null>(null)
  const [hint, setHint] = useState<'off' | 'on' | 'gone'>('off')
  const list = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLInputElement>(null)

  // ===== 1. What shows: everything, what matches, or what is close ==========
  const found = typed.trim() ? findDishes(dishes, typed) : dishes
  const close = found.length === 0 ? closeDishes(dishes, typed) : []
  const shown = found.length > 0 ? found : close
  const sendAt = shown.length
  const here = at < 0 ? at : Math.min(at, sendAt)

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
  const openKeys = () => {
    box.current?.blur()
    setHint('gone')
    setKeys(0)
  }
  const pressKey = (i: number) => {
    const key = TV_KEYS[i] ?? ''
    if (key === 'Done') {
      setKeys(null)
      setAt(shown.length > 0 ? 0 : ICON)
      return
    }
    setKeys(i)
    setTyped((t) => keyboardType(t, key))
    setAt(0)
  }

  // While the guest types, the Concierge leaves the keys to this panel.
  const typing = inBox || keys !== null
  useEffect(() => {
    if (typing) document.body.dataset.tvTyping = '1'
    else delete document.body.dataset.tvTyping
    return () => {
      delete document.body.dataset.tvTyping
    }
  }, [typing])

  // ===== 2. The remote ======================================================
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // a. Our keyboard is open: arrows move, OK types, Back closes it.
      if (keys !== null) {
        if (!isOk(e.key) && !isBack(e.key) && !isArrow(e.key)) return
        e.preventDefault()
        if (isBack(e.key)) {
          setKeys(null)
          setAt(ICON)
        } else if (isOk(e.key)) pressKey(keys)
        else setKeys(keyboardMove(keys, e.key))
        return
      }
      // b. The TV's keyboard has the box: letters and Backspace are its own.
      if (inBox) {
        if (e.key === 'ArrowDown' || e.key === 'Enter') {
          e.preventDefault()
          box.current?.blur()
          setAt(shown.length > 0 ? 0 : SEARCH)
        } else if (isBack(e.key) && e.key !== 'Backspace') {
          e.preventDefault()
          box.current?.blur()
          setAt(SEARCH)
        }
        return
      }
      // c. Moving about the menu. Back is the Concierge's.
      if (!isOk(e.key) && !isArrow(e.key)) return
      e.preventDefault()
      if (here === SEARCH || here === ICON) {
        if (e.key === 'ArrowDown') return setAt(0)
        if (e.key === 'ArrowRight') return setAt(ICON)
        if (e.key === 'ArrowLeft') return setAt(SEARCH)
        if (isOk(e.key) && here === ICON) return openKeys()
        if (isOk(e.key)) {
          box.current?.focus()
          if (hint === 'off') setHint('on')
        }
        return
      }
      if (e.key === 'ArrowUp') return setAt(here === 0 ? SEARCH : here - 1)
      if (e.key === 'ArrowDown') return setAt(Math.min(sendAt, here + 1))
      if (here === sendAt) {
        if (isOk(e.key)) send()
        return
      }
      const dish = shown[here]
      if (!dish) return
      if (e.key === 'ArrowLeft') change(dish.id, -1)
      else change(dish.id, 1)
    }
    // Capture: this panel hears each key before the Concierge does, and a key
    // it took is marked (preventDefault) so the Concierge leaves it alone.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  // The place the remote is on stays in sight.
  useEffect(() => {
    if (here < 0 || inBox || keys !== null) return
    const row = list.current?.querySelector<HTMLElement>(`[data-at="${here}"]`)
    row?.scrollIntoView({ block: 'nearest' })
    row?.focus({ preventScroll: true })
  }, [here, inBox, keys])

  // ===== 2. The screen ======================================================
  return (
    <div className={`${styles.panel} ${own.menu}`} aria-label={`${place} menu`}>
      <div className={own.place}>
        <span className={own.placeName}>{place}</span>
        {dial && <span className={own.placeDial}>Dial {dial}</span>}
        <span className={own.search}>
          <input
            ref={box}
            type="search"
            className={`${own.box} ${here === SEARCH || inBox ? own.boxOn : ''}`}
            value={typed}
            placeholder="Search"
            aria-label="Search the menu"
            autoComplete="off"
            enterKeyHint="search"
            maxLength={40}
            tabIndex={-1}
            onChange={(e) => {
              setTyped(e.target.value)
              setAt(SEARCH)
            }}
            onFocus={() => setInBox(true)}
            onBlur={() => setInBox(false)}
          />
          <button
            type="button"
            tabIndex={-1}
            className={`${own.icon} ${here === ICON && keys === null ? own.boxOn : ''}`}
            aria-label="Use the on screen keyboard"
            onClick={openKeys}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2" y="6" width="20" height="12" rx="2" />
              <path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10" />
            </svg>
          </button>
          {hint === 'on' && (
            <span className={own.hint} role="note">
              No keyboard? Use this one
              <button
                type="button"
                tabIndex={-1}
                className={own.hintClose}
                aria-label="Close"
                onClick={() => setHint('gone')}
              >
                ×
              </button>
            </span>
          )}
        </span>
      </div>
      <h2 className={styles.ask}>What would you like?</h2>
      <p className={own.how}>
        {found.length === 0 && close.length > 0
          ? `“${typed.trim()}” is not on the menu, but you might like one of these.`
          : found.length === 0
            ? `Nothing on the menu matches “${typed.trim()}”.`
            : 'Right adds one, left takes one away. Then Send order.'}
      </p>
      <div ref={list} className={own.list} role="list" aria-label="The menu">
        {shown.map((d, i) => {
          const n = count.get(d.id) ?? 0
          const heading = i === 0 || shown[i - 1]?.section !== d.section
          return (
            <div key={d.id} role="listitem" className={own.item}>
              {heading && <p className={own.section}>{d.section}</p>}
              <div
                data-at={i}
                tabIndex={-1}
                className={`${own.dish} ${i === here && keys === null ? own.on : ''}`}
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
        className={`${own.send} ${here === sendAt && keys === null ? own.on : ''}`}
        disabled={items.length === 0 || sending}
        onClick={() => {
          setAt(sendAt)
          send()
        }}
        ref={(b) => {
          // The Send row is outside the list, so it is found here too.
          if (b && here === sendAt && !typing) b.focus({ preventScroll: true })
        }}
      >
        <span>{sending ? 'Sending…' : 'Send order'}</span>
        <span className={own.total}>{formatPrice(total, currency)}</span>
      </button>
      {keys !== null && <TvKeyboard at={keys} typed={typed} onPress={pressKey} />}
    </div>
  )
}
