// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/Phone.tsx: what opens on a guest's phone when they scan the QR code.
 * First the question (Chat.tsx, Private Opinions); under it, while they are
 * staying in a hotel, what they may order or ask for (_order/).
 *
 * Why: Anthony, 2026-12-28: "you can scan this on your phone to make your
 * orders and also drop your opinion". A restaurant's code, or a stay that
 * has ended, opens Private Opinions alone.
 *
 * The phone's own Back button goes back from a menu to the question, as in
 * any app. What was typed there is kept meanwhile.
 *
 * Never: ask the guest to sign in, or for a name or phone.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import { MENU_OF, stateWords } from '../../lib/concierge/offer'
import { useNews } from '../../lib/net'
import { Chat } from './Chat'
import { codeFromAddress } from './link'
import { Choices, dishesOf, placeOf, thingsOf, type View } from './_order/Choices'
import { Menu } from './_order/Menu'
import { Things } from './_order/Things'
import { readGuestOffer, sendGuestAsk, sendGuestOrder, type GuestOffer } from './_order/talk'
import page from './o.module.css'
import styles from './_order/order.module.css'

const EVERY_MS = 30_000

export function Phone() {
  const [code, setCode] = useState<string | null>(null)
  const [offer, setOffer] = useState<GuestOffer | null>(null)
  const [view, setView] = useState<View | null>(null)

  // ===== 1. What this stay is offered, now and every 30 seconds ==============
  const load = useCallback(async () => {
    const found = codeFromAddress(location.search)
    if (!found) return
    const next = await readGuestOffer(found)
    setCode(found)
    // Offline keeps what is on the screen.
    if (next !== 'offline') setOffer(next === 'closed' ? null : next)
  }, [])
  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])
  useNews(load, EVERY_MS)

  // ===== 2. The phone's Back button ==========================================
  useEffect(() => {
    // A refresh inside a menu comes back to the question.
    if (history.state?.view) history.replaceState(null, '')
    const onBack = () => setView((history.state?.view as View | undefined) ?? null)
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])
  const go = (next: View) => {
    history.pushState({ view: next }, '')
    setView(next)
    window.scrollTo(0, 0)
  }

  // ===== 3. The screen =======================================================
  const job = view === 'kitchen' || view === 'bar' ? view : null
  const kind = Object.keys(MENU_OF).find((k) => MENU_OF[k] === job) ?? ''
  const waits = offer?.asks.some((a) => a.kind === kind && !a.doneAt)
  const inside = Boolean(view && offer && code)
  return (
    <>
      <div hidden={inside}>
        <Chat
          mark={offer ? 'Opinions and Concierge' : 'Private Opinions'}
          more={(answered) => offer && <Choices offer={offer} answered={answered} onOpen={go} />}
        />
      </div>
      {inside && offer && code && (
        <main className={page.page}>
          <button type="button" className={styles.back} onClick={() => history.back()}>
            <span aria-hidden="true">‹</span> Back
          </button>
          {job && (
            <Menu
              key={job}
              dishes={dishesOf(offer, job)}
              place={placeOf(offer, job)}
              room={offer.room}
              currency={offer.currency}
              waiting={
                waits
                  ? `Your last order is with them. ${stateWords(offer.asks, kind, true)}.`
                  : null
              }
              onDone={() => history.back()}
              onSend={async (items) => {
                const sent = await sendGuestOrder(code, items, `The ${placeOf(offer, job)}`)
                void load()
                return sent
              }}
            />
          )}
          {view === 'ask' && (
            <Things
              things={thingsOf(offer)}
              asks={offer.asks}
              onAsk={async (what, choice) => {
                const sent = await sendGuestAsk(code, what, choice)
                void load()
                return sent
              }}
            />
          )}
        </main>
      )}
    </>
  )
}
