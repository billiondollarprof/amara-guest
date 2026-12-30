// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/PlaceWindow.tsx: the room picked for a TV has one already. One more TV
 * for the room, or does it take the other one's place?
 *
 * Why: Anthony, 2026-12-30: "Can a room have 2 TVs?" A suite has a TV in the
 * bedroom and one in the sitting room; a broken TV is swapped.
 *
 * Never: pair until the person has answered, or take a TV off that they did
 * not name.
 */
'use client'

import { useRef, useState } from 'react'
import { TVS_IN_AN_AREA, TVS_IN_A_ROOM, tvLabels } from '@amara/shared'
import type { HowToPair, RoomTv } from '@/lib/venues/tvs'
import { FloatingWindow, floatingStyles as styles } from '@/lib/ui/FloatingWindow'
import { Cut } from '@/lib/ui/Cut'
import { Icon } from '@/lib/ui/Icon'
import { Pick } from '@/lib/ui/Pick'
import { nameProblem, TvName } from './TvName'
import own from './tvs.module.css'

const [ADD, REPLACE] = ['add', 'replace']

type Props = {
  // "Room 101".
  room: string
  // An area's TVs number themselves; a room's are named.
  area: boolean
  there: RoomTv[]
  // Every TV at the hotel, for the names in use.
  tvs: RoomTv[]
  // Already said: one more TV.
  adding: boolean
  // Pairs: null when done, or a plain sentence on what went wrong.
  run: (how: HowToPair) => Promise<string | null>
  onClose: () => void
}

export function PlaceWindow({ room, area, there, tvs, adding, run, onClose }: Props) {
  const most = area ? TVS_IN_AN_AREA : TVS_IN_A_ROOM
  const full = there.length >= most
  const [choice, setChoice] = useState<string | null>(adding ? ADD : null)
  const [old, setOld] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  // Set at once, before the screen redraws, so two quick taps run once.
  const running = useRef(false)
  const labels = tvLabels(there.map((t) => t.name))

  // A full room has one answer; a room with one TV has one to replace.
  const what = full ? REPLACE : choice
  const at = there.length === 1 ? 0 : there.findIndex((t) => t.tv_id === old)
  const replaced = what === REPLACE ? there[at] : undefined
  const choices = [
    { value: ADD, label: 'One more TV' },
    {
      value: REPLACE,
      label:
        there.length > 1
          ? 'Replace a TV'
          : there[0]?.name
            ? `Replace ${there[0].name}`
            : 'Replace the TV there',
    },
  ]

  async function go() {
    if (running.current) return
    if (!what) return setProblem('Please pick one.')
    const wrong = what === ADD && !area ? nameProblem(name, labels) : null
    if (wrong) return setProblem(wrong)
    if (what === REPLACE && !replaced) return setProblem('Please pick the TV to replace.')
    running.current = true
    setBusy(true)
    setProblem(null)
    const answer = await run(
      replaced
        ? { name: null, replaces: replaced.tv_id }
        : { name: name.trim() || null, replaces: null },
    )
    running.current = false
    setBusy(false)
    if (answer !== null) setProblem(answer)
  }

  return (
    <FloatingWindow
      title={`${room} has ${there.length === 1 ? 'a TV' : `${there.length} TVs`} already`}
      why={
        full
          ? `${area ? 'An area' : 'A room'} can have ${most}. This one takes the place of another.`
          : 'Is this one more TV there, or does it replace another?'
      }
      busy={busy}
      onClose={onClose}
    >
      <div className={own.place}>
        {!full && (
          <div className={own.list} role="radiogroup" aria-label="Add or replace">
            {choices.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={choice === value}
                onClick={() => {
                  setProblem(null)
                  setChoice(value)
                }}
              >
                <Cut>{label}</Cut>
                {choice === value && <Icon name="check" size={18} />}
              </button>
            ))}
          </div>
        )}
        {what === ADD && !area && (
          <TvName
            value={name}
            onChange={(next) => {
              setProblem(null)
              setName(next)
            }}
            tvs={tvs}
            taken={labels}
          />
        )}
        {what === REPLACE && there.length > 1 && (
          <Pick
            label="Which TV does it replace?"
            empty="Which TV?"
            options={there.map((t, i) => ({ value: t.tv_id, label: labels[i] ?? 'TV' }))}
            value={replaced?.tv_id ?? null}
            onPick={(id) => {
              setProblem(null)
              setOld(id)
            }}
          />
        )}
        {replaced && (
          <p className={styles.why}>
            {there.length === 1 && !replaced.name ? 'The TV there now' : `The TV “${labels[at]}”`}{' '}
            stops showing {area ? 'this area' : 'this room'} and shows a new code.
          </p>
        )}
        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
      </div>
      <div className={styles.buttons}>
        <button type="button" className={styles.button} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={styles.go} disabled={busy} onClick={() => void go()}>
          {busy ? 'Pairing…' : 'Pair the TV'}
        </button>
      </div>
    </FloatingWindow>
  )
}
