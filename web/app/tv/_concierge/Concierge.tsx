// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/Concierge.tsx: the Concierge on a hotel room's TV (BUILD
 * 4.2, PLAN.md section 7), worked with the remote. Six big buttons first:
 * Order food, Order drinks, Housekeeping, Front desk, Taxi and airport,
 * Good to know (the Wi-Fi with a QR code that joins the phone, meals,
 * checkout, the numbers to dial). A group opens its own page of the same
 * buttons (shared/src/doors.ts). OK asks; a thing with a choice (a time, how
 * soon) opens the choices first. Back goes back one step, to the button it
 * came from, and after a minute with no press the TV returns to its pictures.
 *
 * Why: Anthony, 2026-12-28: "the guests would easily understand what to do".
 * Each button shows its own request's state ("Asked at 9:12 pm", "Done"), so
 * the guest knows it arrived, and the number to dial for it ("or dial 2").
 * Order food opens the kitchen's menu and Order drinks the bar's
 * (MenuPanel.tsx, HOTEL-OPS.md item 4, BOOKINGS-AND-BILLS.md section 5) when
 * that department has priced dishes on it, with the name and number the hotel
 * gave the department.
 *
 * Never: let a guest type; show another stay's requests (the database gives
 * this stay's only); promise a time the hotel has not agreed to.
 */
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  clockWords,
  conciergeDoors,
  conciergeItem,
  dialFor,
  gridMove,
  isArrow,
  isBack,
  isOk,
  type ConciergeItem,
  type Door,
} from '@amara/shared'
import type { Details } from '../link'
import { hasDetails } from '../InfoStrip'
import { GoodToKnow } from './GoodToKnow'
import { MenuPanel } from './MenuPanel'
import { Tiles, type Tile } from './Tiles'
import { readOffer, sendAsk, sendOrder, type Ask, type Job, type Offer } from './talk'
import styles from './concierge.module.css'

// Three big buttons across; the times to choose from, four.
const COLS = 3
const CHOICE_COLS = 4
const IDLE_MS = 60_000
const INFO = 'info'
// A menu panel is 'menu:kitchen' or 'menu:bar'.
const MENU = 'menu:'
const MENU_OF: Record<string, Job> = { room_service: 'kitchen', bar_service: 'bar' }
const FALLBACK: Record<Job, string> = { kitchen: 'Kitchen', bar: 'Bar' }

type Props = {
  details: Details | undefined
  currency: string
  // The remote is up on "Exit app", and onUp sends it there.
  away: boolean
  onUp: () => void
  onClose: () => void
}
// "Asked at 9:12 pm" or "Done", from this stay's newest request of a kind.
function stateWords(asks: Ask[], kind: string): string | null {
  const last = asks.find((a) => a.kind === kind)
  if (!last) return null
  if (last.doneAt) return 'Done'
  // A time was picked: that is the time to show, never the time of asking,
  // which reads as "your wake up call is at 9:12 pm". Asked, not promised.
  if (/^\d{2}:\d{2}$/.test(last.choice ?? '')) return `Asked for ${clockWords(last.choice!)}`
  const at = new Date(last.askedAt)
  const hhmm = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  return `Asked at ${clockWords(hhmm)}`
}

// On a group's button: the newest thing in it still on its way.
function groupState(asks: Ask[], items: ConciergeItem[]): string | null {
  const last = asks.find((a) => !a.doneAt && items.some((i) => i.kind === a.kind))
  const words = last && stateWords(asks, last.kind)
  if (!last || !words) return null
  return `${conciergeItem(last.kind)?.title}: ${words.charAt(0).toLowerCase()}${words.slice(1)}`
}

export function Concierge({ details, currency, away, onUp, onClose }: Props) {
  const [offer, setOffer] = useState<Offer | null>(null)
  // The first answer is in (or failed): only then are the tiles drawn, so
  // they never move under the remote.
  const [ready, setReady] = useState(false)
  // The button lit on the first page, and on the open group's page.
  const [at, setAt] = useState(0)
  const [group, setGroup] = useState<string | null>(null)
  const [inside, setInside] = useState(0)
  // The open panel: a kind's choices, or Good to know.
  const [panel, setPanel] = useState<string | null>(null)
  const [pick, setPick] = useState(0)
  const [note, setNote] = useState<{ ok: boolean; words: string } | null>(null)
  const [sending, setSending] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const times = useRef<HTMLDivElement>(null)

  // ===== 1. What this room is offered, read now and every 30 seconds =========
  const refresh = useCallback(async () => {
    const next = await readOffer()
    if (next) setOffer(next)
  }, [])
  useEffect(() => {
    let stopped = false
    const run = () =>
      void readOffer().then((next) => {
        if (stopped) return
        if (next) setOffer(next)
        setReady(true)
      })
    run()
    const timer = setInterval(run, 30_000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [])

  // Each department's dishes, its name and its number.
  const dishesOf = (job: Job) => (offer?.menu ?? []).filter((d) => d.department === job)
  const departmentOf = (job: Job) => offer?.departments.find((d) => d.job === job)
  const dialOf = (kind: string, job: Job | undefined) =>
    (job && departmentOf(job)?.dial) || dialFor(kind, details?.dial ?? [])
  const hasMenu = (kind: string) => {
    const job = MENU_OF[kind]
    return job !== undefined && dishesOf(job).length > 0
  }
  // What is on one button: a thing to ask for. Food and drinks say whose
  // menu it is, by the department's own name.
  const tileOf = (item: ConciergeItem): Tile => {
    const job = MENU_OF[item.kind]
    const place = job && (departmentOf(job)?.name ?? FALLBACK[job]).replace(/^the /i, '')
    return {
      key: item.kind,
      icon: item.kind,
      title: item.title,
      line: !place
        ? item.line
        : hasMenu(item.kind)
          ? `From the ${place}, to your room`
          : `The ${place} calls for your order`,
      dial: dialOf(item.kind, job),
      state: stateWords(offer?.asks ?? [], item.kind),
    }
  }
  const doors = conciergeDoors(offer?.off ?? [], hasDetails(details))
  const doorTile = (door: Door): Tile => {
    const [first] = door.items
    // One thing behind it: the button is that thing, with the door's name.
    if (door.items.length === 1 && first) {
      const tile = tileOf(first)
      const icon = MENU_OF[first.kind] ? door.key : tile.icon
      return { ...tile, key: door.key, icon, title: door.title }
    }
    return {
      ...door,
      icon: door.key,
      dial: first ? dialOf(first.kind, undefined) : null,
      state: groupState(offer?.asks ?? [], door.items),
    }
  }
  // The open group's page. A group the hotel has just cut to one thing, or
  // none, is no page any more: back to the first one.
  const page = doors.find((d) => d.key === group && d.items.length > 1)
  const tiles = page ? page.items.map(tileOf) : doors.map(doorTile)
  const here = Math.min(page ? inside : at, Math.max(tiles.length - 1, 0))
  const open = panel && panel !== INFO && !panel.startsWith(MENU) ? conciergeItem(panel) : undefined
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
  // An order from a menu. Sent: back to the tiles. Not sent: the menu
  // stays, with what was chosen, so the guest can try again.
  const order = useCallback(
    async (items: { dish: string; qty: number }[], place: string) => {
      if (sending) return
      setSending(true)
      const sent = await sendOrder(items, place)
      setSending(false)
      setNote(sent)
      if (sent.ok) setPanel(null)
      void refresh()
    },
    [sending, refresh],
  )
  const press = (i: number) => {
    const door = page ? undefined : doors[i]
    const item = page ? page.items[i] : door?.items.length === 1 ? door.items[0] : undefined
    if (!door && !item) return
    setNote(null)
    if (!item) {
      if (door?.key === INFO) setPanel(INFO)
      else if (door) {
        setGroup(door.key)
        setInside(0)
      }
      return
    }
    const job = MENU_OF[item.kind]
    if (job && hasMenu(item.kind) && offer?.guest) {
      setPanel(MENU + job)
      return
    }
    if (item.choices) {
      setPanel(item.kind)
      // The wake up call opens on 7 am, near where most people land.
      setPick(
        Math.max(
          0,
          item.choices.findIndex(([value]) => value === '07:00'),
        ),
      )
      return
    }
    void ask(item.kind, null)
  }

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
      // The guest is typing a search, or the menu took this key (it hears
      // keys first): the menu has every key, even Backspace and Back
      // (MenuPanel.tsx). Still a press, so no time out.
      if (document.body.dataset.tvTyping === '1' || e.defaultPrevented)
        return setLastPress(Date.now())
      if (!isOk(e.key) && !isBack(e.key) && !isArrow(e.key)) return
      e.preventDefault()
      setLastPress(Date.now())
      if (isBack(e.key)) {
        if (panel) setPanel(null)
        else if (page) setGroup(null)
        else onClose()
        return
      }
      // The menu works its own rows (MenuPanel.tsx).
      if (panel === INFO || panel?.startsWith(MENU)) return
      if (panel) {
        if (isOk(e.key)) void ask(panel, choices[pick]?.[0] ?? null)
        else setPick((p) => gridMove(p, e.key, choices.length, CHOICE_COLS))
        return
      }
      if (!ready) return
      if (isOk(e.key)) press(here)
      else if (e.key === 'ArrowUp' && here < COLS) onUp()
      else (page ? setInside : setAt)(gridMove(here, e.key, tiles.length, COLS))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // The focused tile takes the browser's focus too, for screen readers.
  useEffect(() => {
    if (panel || away) return
    const button = grid.current?.querySelectorAll('button')[here]
    button?.focus({ preventScroll: true })
  }, [here, away, panel, group, ready, tiles.length])
  // And so does the lit time or choice.
  const isChoosing = Boolean(open)
  useEffect(() => {
    if (!isChoosing || away) return
    times.current?.querySelectorAll('button')[pick]?.focus({ preventScroll: true })
  }, [isChoosing, away, pick])

  // ===== 4. The screen =======================================================
  const menuJob = panel?.startsWith(MENU) ? (panel.slice(MENU.length) as Job) : null
  // The page says where the guest is: the button they pressed.
  const title = menuJob
    ? menuJob === 'bar'
      ? 'Order drinks'
      : 'Order food'
    : panel === INFO
      ? 'Good to know'
      : (open?.title ?? page?.title ?? 'Concierge')
  const question = page ? 'What do you need?' : 'What would you like?'
  return (
    <section className={styles.concierge} aria-label="Concierge">
      <header className={styles.head}>
        <h1 className={styles.title}>{title}</h1>
        {offer && !offer.guest ? (
          <p className={styles.quiet}>Requests open once a guest is checked in to this room.</p>
        ) : (
          !panel && <p className={styles.quiet}>{question}</p>
        )}
      </header>

      {!panel && ready && (
        <Tiles
          key={page?.key ?? 'doors'}
          tiles={tiles}
          at={here}
          lit={!away}
          grid={grid}
          onPick={(i) => {
            ;(page ? setInside : setAt)(i)
            setLastPress(Date.now())
            press(i)
          }}
        />
      )}

      {panel === INFO && <GoodToKnow details={details} />}

      {menuJob && (
        <MenuPanel
          key={menuJob}
          dishes={dishesOf(menuJob)}
          place={departmentOf(menuJob)?.name ?? FALLBACK[menuJob]}
          currency={currency}
          sending={sending}
          dial={dialOf(menuJob === 'bar' ? 'bar_service' : 'room_service', menuJob)}
          onSend={(items) => void order(items, departmentOf(menuJob)?.name ?? FALLBACK[menuJob])}
        />
      )}

      {open && (
        <div className={styles.panel} aria-label={open.title}>
          <h2 className={styles.ask}>{open.ask}</h2>
          <div ref={times} className={styles.choices} role="list">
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
          : `Use the arrows on your remote, then OK. Press Back to ${page ? 'return' : 'close'}.`}
      </p>
    </section>
  )
}
