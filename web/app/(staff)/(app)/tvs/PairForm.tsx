// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/PairForm.tsx: give a TV its room. Opened from the TV's own QR code, the
 * letters are already in and only the room is asked. Otherwise it says how
 * to open the TV's page, scans the TV or takes its 6 letters, then the room.
 *
 * Why: Anthony, 2026-12-28: "make sure it's a very simple process." Scan,
 * tap the room, done.
 *
 * Never: pair by itself when the page opens. A QR code can be anybody's, so a
 * person looks at the letters, picks the room and presses Pair. A room that
 * has a TV already is asked about first (PlaceWindow.tsx).
 */
'use client'

import { Fragment, useState } from 'react'
import { USUAL_AREAS, placeWord } from '@amara/shared'
import { useVenue } from '@/lib/venues/context'
import { saveRoom, wantArea, type Room } from '@/lib/venues/data'
import { nudgeTvs } from '@/lib/stays/nudge'
import { pairTv, roomTvs, tvAddress, type HowToPair, type RoomTv } from '@/lib/venues/tvs'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { NO_CONNECTION } from '@/lib/net'
import { Icon } from '@/lib/ui/Icon'
import { Info } from '@/lib/ui/Info'
import { Pick } from '@/lib/ui/Pick'
import styles from '@/lib/ui/panels.module.css'
import { PlaceWindow } from './PlaceWindow'
import { ScanWindow } from './ScanWindow'
import own from './tvs.module.css'

type Props = {
  // The hotel's areas, not its rooms.
  areas: boolean
  rooms: Room[]
  tvs: Map<string, RoomTv[]>
  // The letters from the QR code, or ''.
  scanned: string
  picked: string | null
  // Add another TV was pressed for the picked room: one more, not a swap.
  adding: boolean
  onPick: (roomId: string | null) => void
  onPaired: () => void
}

export function PairForm(props: Props) {
  const { areas, rooms, tvs, scanned, picked, adding, onPick, onPaired } = props
  const { db, venue, canEdit } = useVenue()
  const [removing, setRemoving] = useState(false)
  const restaurant = venue.kind === 'restaurant'
  const one = areas ? 'area' : placeWord(venue.kind, false)
  const [code, setCode] = useState(scanned.length === 6 ? scanned : '')
  const [fromTv, setFromTv] = useState(scanned.length === 6)
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const room = rooms.find((r) => r.id === picked) ?? null
  const there = (room && tvs.get(room.id)) ?? []
  const letters = code.toUpperCase().replace(/[^A-Z]/g, '')
  const named = (r: Room) => (restaurant || areas ? r.number : `Room ${r.number}`)

  // ===== 1. Pair ==============================================================
  async function pair(how: HowToPair): Promise<string | null> {
    if (!room) return `Please pick the ${one}.`
    // A usual area gets its row now, with its first TV.
    let id = room.id
    if (room.area && id.startsWith('usual-')) {
      const made = await wantArea(db, venue.id, room.area)
      if (made.problem !== null) return made.problem
      id = made.data
    }
    const answer = await pairTv(db, venue.id, id, letters, how, areas)
    if (answer.problem !== null) {
      // A plain no is a no: a colleague may have paired another TV meanwhile.
      if (answer.problem !== NO_CONNECTION) {
        onPaired()
        return answer.problem
      }
      // On a weak network the TV may be paired and only the answer lost. So
      // look at the room before saying it failed.
      const now = await roomTvs(db, venue.id)
      const known = there.map((t) => t.tv_id)
      const arrived = now.data?.some((t) => t.room_id === id && !known.includes(t.tv_id))
      onPaired()
      if (!arrived) return answer.problem
    }
    setSaved(
      `${named(room)} has its ${how.name ? `${how.name} TV` : 'TV'}. It is ready within a few seconds.`,
    )
    // A TV that was there before lets go at once.
    if (how.replaces) nudgeTvs(db, venue.id)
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
    setProblem(await pair({ name: null, replaces: null }))
    setBusy(false)
  }
  // An area the hotel named itself can go again. The usual ones stay.
  const ownArea = room?.area && !USUAL_AREAS.some((u) => u.name === room.number) ? room : null
  // Rooms still without a TV first. Areas keep the order of their tiles.
  const order = areas
    ? rooms
    : [...rooms.filter((r) => !tvs.has(r.id)), ...rooms.filter((r) => tvs.has(r.id))]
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
            The TV shows a square code and 6 letters. Press Scan the TV and point your phone at the
            square code, or type the letters. Then pick the {one}.
          </p>
          {areas ? (
            <p>
              An area can have many TVs. Pair each one with the same area, and they all show the
              same thing. A TV in an area never shows a guest’s name.
            </p>
          ) : (
            !restaurant && (
              <p>
                A room can have more than one TV. Pair each one with the same room, and every one
                shows the same guest.
              </p>
            )
          )}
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
                <span className={own.stepWords}>Scan the square code on the TV</span>
                <button
                  type="button"
                  className={`${styles.primary} ${own.scan}`}
                  onClick={() => {
                    setProblem(null)
                    setSaved(null)
                    setScanning(true)
                  }}
                >
                  <Icon name="scan" size={20} />
                  Scan the TV
                </button>
                <label className={own.or} htmlFor="tv-code">
                  Or type its 6 letters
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
        <div className={fromTv ? undefined : own.third}>
          <span className={fromTv ? styles.label : own.stepWords} id="tv-room">
            Which {one} is the TV in?
          </span>
          <Pick
            options={order.map((r) => ({
              value: r.id,
              label: tvs.has(r.id)
                ? `${r.number} (${tvs.get(r.id)!.length === 1 ? 'has a TV' : `${tvs.get(r.id)!.length} TVs`})`
                : r.number,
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
          {ownArea && canEdit && !tvs.has(ownArea.id) && (
            <button type="button" className={styles.link} onClick={() => setRemoving(true)}>
              Remove {ownArea.number}
            </button>
          )}
        </div>
      </div>
      {scanning && (
        <ScanWindow
          onLetters={(found) => {
            setCode(found)
            setFromTv(true)
            setScanning(false)
          }}
          onClose={() => setScanning(false)}
        />
      )}
      {asking && room && !restaurant && (
        <PlaceWindow
          room={named(room)}
          area={areas}
          there={there}
          tvs={[...tvs.values()].flat()}
          adding={adding}
          run={pair}
          onClose={() => setAsking(false)}
        />
      )}
      {removing && ownArea && (
        <ConfirmWindow
          title={`Remove ${ownArea.number}?`}
          why="It stays in Removed for 30 days, where you can put it back."
          action="Remove"
          doing="Removing…"
          danger
          run={async () => {
            const answer = await saveRoom(db, ownArea.id, { archived_at: new Date().toISOString() })
            if (answer.problem === null) {
              onPick(null)
              onPaired()
            }
            return answer.problem
          }}
          onDone={() => setRemoving(false)}
          onCancel={() => setRemoving(false)}
        />
      )}
      {asking && room && restaurant && (
        <ConfirmWindow
          title={`${named(room)} already has a TV`}
          why="This TV takes its place. The other one stops showing anything and shows a new code."
          action="Use this TV"
          doing="Pairing…"
          run={() => pair({ name: null, replaces: there[0]?.tv_id ?? null })}
          onDone={() => setAsking(false)}
          onCancel={() => setAsking(false)}
        />
      )}
    </form>
  )
}
