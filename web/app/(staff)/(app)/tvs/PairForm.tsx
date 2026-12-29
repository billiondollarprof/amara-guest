// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/PairForm.tsx: give a TV its room. Opened from the TV's own QR code, the
 * letters are already in and only the room is asked. Otherwise it says how
 * to open the TV's page, takes the 6 letters, then the room.
 *
 * Why: Anthony, 2026-12-28: "make sure it's a very simple process." Scan,
 * tap the room, done.
 *
 * Never: pair by itself when the page opens. A QR code can be anybody's, so a
 * person looks at the letters, picks the room and presses Pair. A room that
 * has a TV already is asked about first.
 */
'use client'

import { Fragment, useState } from 'react'
import { placeWord } from '@amara/shared'
import { useVenue } from '@/lib/venues/context'
import type { Room } from '@/lib/venues/data'
import { nudgeTvs } from '@/lib/stays/nudge'
import { pairTv, roomTvs, tvAddress, type RoomTv } from '@/lib/venues/tvs'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Info } from '@/lib/ui/Info'
import { Pick } from '@/lib/ui/Pick'
import styles from '@/lib/ui/panels.module.css'
import own from './tvs.module.css'

type Props = {
  rooms: Room[]
  tvs: Map<string, RoomTv>
  // The letters from the QR code, or ''.
  scanned: string
  picked: string | null
  onPick: (roomId: string | null) => void
  onPaired: () => void
}

export function PairForm({ rooms, tvs, scanned, picked, onPick, onPaired }: Props) {
  const { db, venue } = useVenue()
  const restaurant = venue.kind === 'restaurant'
  const one = placeWord(venue.kind, false)
  const [code, setCode] = useState(scanned.length === 6 ? scanned : '')
  const [fromTv, setFromTv] = useState(scanned.length === 6)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const room = rooms.find((r) => r.id === picked) ?? null
  const letters = code.toUpperCase().replace(/[^A-Z]/g, '')
  const named = (r: Room) => (restaurant ? r.number : `Room ${r.number}`)

  // ===== 1. Pair ==============================================================
  async function pair(): Promise<string | null> {
    if (!room) return `Please pick the ${one}.`
    const answer = await pairTv(db, venue.id, room.id, letters)
    if (answer.problem !== null) {
      // On a weak network the TV may be paired and only the answer lost. So
      // look at the room before saying it failed.
      const now = await roomTvs(db, venue.id)
      const had = tvs.get(room.id)?.paired_at
      const has = now.data?.find((t) => t.room_id === room.id)?.paired_at
      onPaired()
      if (!has || has === had) return answer.problem
    }
    setSaved(`${named(room)} has its TV. It is ready within a few seconds.`)
    // A TV that was there before lets go at once.
    if (tvs.has(room.id)) nudgeTvs(db, venue.id)
    setCode('')
    setFromTv(false)
    setAsking(false)
    onPick(null)
    // The used letters leave the address, without the page loading again.
    if (scanned)
      history.replaceState(
        null,
        '',
        location.pathname.startsWith('/admin') ? '?tab=tvs' : location.pathname,
      )
    onPaired()
    return null
  }
  async function press(event: React.FormEvent) {
    event.preventDefault()
    if (busy) return
    setSaved(null)
    setProblem(null)
    if (letters.length !== 6) return setProblem('The code is the 6 letters on the TV.')
    if (!room) return setProblem(`Please pick the ${one}.`)
    if (tvs.has(room.id)) return setAsking(true)
    setBusy(true)
    setProblem(await pair())
    setBusy(false)
  }
  // Rooms still without a TV first.
  const order = [...rooms.filter((r) => !tvs.has(r.id)), ...rooms.filter((r) => tvs.has(r.id))]
  return (
    <form className={styles.panel} aria-label="Pair a TV" onSubmit={press} noValidate>
      <div className={own.head}>
        <h2 className={styles.panelTitle}>Pair a TV</h2>
        <Info title="Pairing a TV">
          <p>
            Pairing tells a TV which {one} it is in. You do it once for each TV, standing in front
            of it.
          </p>
          <p>
            The TV shows a square code and 6 letters. Point your phone’s camera at the square code
            and this page opens with the letters already in. Then pick the {one}.
          </p>
          <p>The letters change every 15 minutes, until the TV is paired.</p>
        </Info>
      </div>

      <div className={own.halves}>
        <div>
          {/* ===== 2. The TV: its letters, scanned or typed ===== */}
          {fromTv ? (
            <div className={own.found}>
              <p className={styles.quiet}>Check that the TV shows these letters.</p>
              <p className={own.letters} aria-label={`Code ${letters.split('').join(' ')}`}>
                {letters.split('').map((l, i) => (
                  <span key={i}>{l}</span>
                ))}
              </p>
              <button
                type="button"
                className={styles.link}
                onClick={() => {
                  setFromTv(false)
                  setCode('')
                  setProblem(null)
                }}
              >
                Not the same? Type them
              </button>
            </div>
          ) : (
            <ol className={own.steps}>
              <li>
                <span className={own.stepWords}>On the TV, open its web browser and go to</span>
                <b className={own.address}>
                  {tvAddress()
                    .split(/(?=[./])/)
                    .map((part) => (
                      <Fragment key={part}>
                        {part}
                        <wbr />
                      </Fragment>
                    ))}
                </b>
              </li>
              <li>
                <label className={own.stepWords} htmlFor="tv-code">
                  Scan the TV with your phone, or type its 6 letters
                </label>
                <input
                  id="tv-code"
                  className={`${styles.field} ${own.code}`}
                  aria-label="Code on the TV"
                  value={code}
                  maxLength={9}
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="ABCDEF"
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                />
              </li>
            </ol>
          )}
        </div>
        {/* ===== 3. The room ===== */}
        <div>
          <span className={`${styles.label} ${own.which}`} id="tv-room">
            Which {one} is the TV in?
          </span>
          <Pick
            options={order.map((r) => ({
              value: r.id,
              label: tvs.has(r.id) ? `${r.number} (has a TV)` : r.number,
            }))}
            value={picked}
            labelledBy="tv-room"
            empty={`Pick the ${one}`}
            onPick={(id) => {
              setProblem(null)
              onPick(id)
            }}
          />
          {problem && (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          )}
          {saved && (
            <p className={styles.saved} role="status">
              {saved}
            </p>
          )}
          <button className={styles.primary} type="submit" disabled={busy}>
            {busy ? 'Pairing…' : room ? `Pair with ${named(room)}` : 'Pair the TV'}
          </button>
        </div>
      </div>
      {asking && room && (
        <ConfirmWindow
          title={`${named(room)} already has a TV`}
          why="This TV takes its place. The other one stops showing anything and shows a new code."
          action="Use this TV"
          doing="Pairing…"
          run={pair}
          onDone={() => setAsking(false)}
          onCancel={() => setAsking(false)}
        />
      )}
    </form>
  )
}
