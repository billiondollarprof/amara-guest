// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/CheckIn.tsx: the visitor checks in. A key card asks their name
 * and their hotel, in one go, the doors close, and when they open again the room greets them.
 *
 * Why: Anthony, 2027-01-02: "since you're promising them you're going to give
 * their guest experience, you first of all give them the experience".
 *
 * The hotel is asked here so it is never asked again further down (Anthony, the
 * same day: "so it becomes one ask"). Their name is enough to open the door.
 *
 * Never: keep or send the name, or play the sound when they turned it off.
 */
'use client'

import { useState, type RefObject } from 'react'
import { GUEST_LIMIT, NAME_LIMIT, usePlace } from './place'
import { fetchArrival, playArrival } from './sound'
import frame from './frame.module.css'
import styles from './checkin.module.css'

export function CheckIn({
  card,
  onArrive,
}: {
  card: RefObject<HTMLDialogElement | null>
  onArrive: (name: string) => void
}) {
  const { name, typed: hotel, setTyped: setHotel, setKnown } = usePlace()
  const [who, setWho] = useState('')
  const [loud, setLoud] = useState(true)
  const [blank, setBlank] = useState(false)
  const close = () => card.current?.close()
  return (
    <dialog
      ref={card}
      className={styles.card}
      aria-labelledby="checkin-words"
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <form
        className={styles.in}
        noValidate
        onFocus={fetchArrival}
        onSubmit={(e) => {
          e.preventDefault()
          const typed = who.trim()
          setBlank(!typed)
          if (!typed) return
          if (loud) playArrival(560)
          close()
          setKnown(!!hotel.trim())
          onArrive(typed)
        }}
      >
        <div className={styles.top}>
          <span>{name}</span>
          <button type="button" className={frame.shut} aria-label="Close" onClick={close}>
            <span />
            <span />
          </button>
        </div>
        <h2 id="checkin-words">
          Who is <em>checking in?</em>
        </h2>
        <label className={styles.field}>
          <span>Your name</span>
          <input
            value={who}
            maxLength={GUEST_LIMIT}
            autoComplete="given-name"
            enterKeyHint="next"
            aria-describedby={blank ? 'checkin-blank' : undefined}
            onChange={(e) => {
              setWho(e.target.value)
              setBlank(false)
            }}
          />
        </label>
        {blank && (
          <p className={styles.blank} id="checkin-blank" role="alert">
            Type a name and the room will use it.
          </p>
        )}
        <label className={styles.field}>
          <span>Your hotel</span>
          <input
            value={hotel}
            maxLength={NAME_LIMIT}
            autoComplete="organization"
            spellCheck={false}
            enterKeyHint="go"
            onChange={(e) => setHotel(e.target.value)}
          />
        </label>
        <div className={styles.acts}>
          <button type="submit" className={frame.button}>
            Open my door
          </button>
          <button
            type="button"
            className={styles.sound}
            aria-pressed={loud}
            onClick={() => setLoud(!loud)}
          >
            <i aria-hidden="true">
              <b />
              <b />
              <b />
              <b />
            </i>
            {loud ? 'Sound on' : 'Sound off'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
