// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/Concierge.tsx: the Concierge on a hotel room's TV (BUILD
 * 4.2, PLAN.md section 7). A grid of tiles worked with the remote: Good to
 * know (the Wi-Fi with a QR code that joins the phone, meals, checkout, the
 * numbers to dial), then what the guest can ask for, by group. OK asks; a
 * tile with a choice (a time, how soon) opens the choices first. Back goes
 * back, and after a minute with no press the TV returns to its pictures.
 *
 * Why: Anthony, 2026-12-13: "a concierge, every possible concierge you can
 * think of". Each tile shows its own request's state ("Asked at 9:12 pm",
 * "Done"), so the guest knows it arrived, and the number to dial for it
 * ("or dial 2"). Room service opens the kitchen's menu (MenuPanel.tsx,
 * HOTEL-OPS.md item 4) when the hotel has priced dishes on it.
 *
 * Never: let a guest type; show another stay's requests (the database gives
 * this stay's only); promise a time the hotel has not agreed to.
 */
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  clockWords,
  conciergeOffer,
  dialFor,
  gridMove,
  isArrow,
  isBack,
  isOk,
  type ConciergeItem,
} from '@amara/shared'
import type { Details } from '../link'
import { hasDetails } from '../InfoStrip'
import { GoodToKnow } from './GoodToKnow'
import { MenuPanel } from './MenuPanel'
import { readOffer, sendAsk, sendOrder, type Ask, type Offer } from './talk'
import styles from './concierge.module.css'

const COLS = 4
const IDLE_MS = 60_000
const INFO = 'info'
const MENU = 'menu'

type Props = { details: Details | undefined; currency: string; onClose: () => void }
type Tile = {
  key: string
  group: string
  title: string
  line: string
  dial?: string | null
  item?: ConciergeItem
}

// "Asked at 9:12 pm" or "Done", from this stay's newest request of a kind.
function stateWords(asks: Ask[], kind: string): string | null {
  const last = asks.find((a) => a.kind === kind)
  if (!last) return null
  if (last.doneAt) return 'Done'
  const at = new Date(last.askedAt)
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  return `Asked at ${clockWords(hhmm)}`
}

export function Concierge({ details, currency, onClose }: Props) {
  const [offer, setOffer] = useState<Offer | null>(null)
  const [at, setAt] = useState(0)
  // The open panel: a kind's choices, or Good to know.
  const [panel, setPanel] = useState<string | null>(null)
  const [pick, setPick] = useState(0)
  const [note, setNote] = useState<{ ok: boolean; words: string } | null>(null)
  const [sending, setSending] = useState(false)
  const grid = useRef<HTMLDivElement>(null)

  // ===== 1. What this room is offered, read now and every 30 seconds =========
  const refresh = useCallback(async () => {
    const next = await readOffer()
    if (next) setOffer(next)
  }, [])
  useEffect(() => {
    let stopped = false
    const run = () =>
      void readOffer().then((next) => {
        if (!stopped && next) setOffer(next)
      })
    run()
    const timer = setInterval(run, 30_000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [])

  const menu = offer?.menu ?? []
  const tiles: Tile[] = [
    ...(hasDetails(details)
      ? [
          {
            key: INFO,
            group: 'While you stay',
            title: 'Good to know',
            line: 'Wi-Fi, meals, numbers',
          },
        ]
      : []),
    ...conciergeOffer(offer?.off ?? []).map((item) => ({
      key: item.kind,
      group: item.group,
      title: item.title,
      line: item.kind === 'room_service' && menu.length > 0 ? 'Order from our menu' : item.line,
      dial: dialFor(item.kind, details?.dial ?? []),
      item,
    })),
  ]
  const open =
    panel && panel !== INFO && panel !== MENU ? tiles.find((t) => t.key === panel)?.item : undefined
  const choices = open?.choices ?? []

  // ===== 2. Asking ===========================================================
  const ask = useCallback(
    async (kind: string, choice: string | null) => {
      if (sending) return
      setSending(true)
      const sent = await sendAsk(kind, choice)
      setSending(false)
      setNote(sent)
      setPanel(null)
      void refresh()
    },
    [sending, refresh],
  )
  // An order from the menu. Sent: back to the tiles. Not sent: the menu
  // stays, with what was chosen, so the guest can try again.
  const order = useCallback(
    async (items: { dish: string; qty: number }[]) => {
      if (sending) return
      setSending(true)
      const sent = await sendOrder(items)
      setSending(false)
      setNote(sent)
      if (sent.ok) setPanel(null)
      void refresh()
    },
    [sending, refresh],
  )
  const press = useCallback(
    (tile: Tile | undefined) => {
      if (!tile) return
      setNote(null)
      if (tile.key === 'room_service' && menu.length > 0 && offer?.guest) {
        setPanel(MENU)
        return
      }
      if (tile.key === INFO || tile.item?.choices) {
        setPanel(tile.key)
        setPick(0)
        return
      }
      void ask(tile.key, null)
    },
    [ask, menu.length, offer?.guest],
  )

  // ===== 3. The remote, and going back to the pictures after a minute =======
  // Only a press restarts the minute: the page above draws again every
  // minute with a new onClose, which must not keep the panel up for ever.
  const [lastPress, setLastPress] = useState(0)
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  }, [onClose])
  useEffect(() => {
    const timer = setTimeout(() => close.current(), IDLE_MS)
    return () => clearTimeout(timer)
  }, [lastPress])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isOk(e.key) && !isBack(e.key) && !isArrow(e.key)) return
      e.preventDefault()
      setLastPress(Date.now())
      if (isBack(e.key)) {
        if (panel) setPanel(null)
        else onClose()
        return
      }
      // The menu works its own rows (MenuPanel.tsx).
      if (panel === INFO || panel === MENU) return
      if (panel) {
        if (isOk(e.key)) void ask(panel, choices[pick]?.[0] ?? null)
        else setPick((p) => gridMove(p, e.key, choices.length, COLS))
        return
      }
      if (isOk(e.key)) press(tiles[at])
      else setAt((a) => gridMove(a, e.key, tiles.length, COLS))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // The focused tile takes the browser's focus too, for screen readers.
  useEffect(() => {
    if (panel) return
    const button = grid.current?.querySelectorAll('button')[at]
    button?.focus({ preventScroll: true })
  }, [at, panel, tiles.length])

  // ===== 4. The screen =======================================================
  const here = Math.min(at, Math.max(tiles.length - 1, 0))
  return (
    <section className={styles.concierge} aria-label="Concierge">
      <header className={styles.head}>
        <p className={styles.eyebrow}>At your service</p>
        <h1 className={styles.title}>Concierge</h1>
        {offer && !offer.guest && (
          <p className={styles.quiet}>Requests open once a guest is checked in to this room.</p>
        )}
      </header>

      {!panel && (
        <div ref={grid} className={styles.grid} role="list">
          {tiles.map((tile, i) => {
            const state = tile.item ? stateWords(offer?.asks ?? [], tile.key) : null
            return (
              <button
                key={tile.key}
                type="button"
                role="listitem"
                className={`${styles.tile} ${i === here ? styles.on : ''}`}
                onClick={() => {
                  setAt(i)
                  setLastPress(Date.now())
                  press(tile)
                }}
              >
                <span className={styles.group}>{tile.group}</span>
                <span className={styles.tileTitle}>{tile.title}</span>
                <span className={styles.line}>{tile.line}</span>
                {tile.dial && <span className={styles.dial}>or dial {tile.dial}</span>}
                {state && (
                  <span className={`${styles.state} ${state === 'Done' ? styles.done : ''}`}>
                    {state}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {panel === INFO && <GoodToKnow details={details} />}

      {panel === MENU && (
        <MenuPanel
          dishes={menu}
          currency={currency}
          sending={sending}
          dial={dialFor('room_service', details?.dial ?? [])}
          onSend={(items) => void order(items)}
        />
      )}

      {open && (
        <div className={styles.panel} aria-label={open.title}>
          <h2 className={styles.ask}>{open.ask}</h2>
          <div className={styles.choices} role="list">
            {choices.map(([value, words], i) => (
              <button
                key={value}
                type="button"
                role="listitem"
                className={`${styles.choice} ${i === pick ? styles.on : ''}`}
                onClick={() => {
                  setLastPress(Date.now())
                  void ask(open.kind, value)
                }}
              >
                {words}
              </button>
            ))}
          </div>
        </div>
      )}

      <p className={styles.note} role="status">
        {sending ? 'Sending…' : (note?.words ?? '')}
      </p>
      <p className={styles.hint} aria-hidden="true">
        {panel
          ? 'Press Back to return'
          : 'Use the arrows on your remote, then OK. Press Back to close.'}
      </p>
    </section>
  )
}
