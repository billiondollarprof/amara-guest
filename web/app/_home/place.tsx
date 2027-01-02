// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/place.tsx: the visitor's own place, held for the whole page: what it is
 * (a hotel, a restaurant, a lounge), its name, and their own name once they
 * check in.
 *
 * Why: a hotel owner types the name once, on the key card or under the TV, and it
 * is on the TV, in the app, on the restaurant's screen and in the form (Anthony,
 * 2027-01-02: "something that would make me, as a manager of a hotel ... want
 * to know more"). What they run decides the words (words.ts).
 *
 * Never: send either name anywhere. They stay in this tab until they press send
 * in the form.
 */
'use client'

import { createContext, useContext, useMemo, useState } from 'react'
import { WORDS, type Kind, type Words } from './words'

type Place = {
  kind: Kind
  words: Words
  /** Change what the page speaks to. The address follows, so it can be shared. */
  pick: (kind: Kind) => void
  typed: string
  name: string
  setTyped: (name: string) => void
  /** The visitor's own name, once they have checked in on the first screen. */
  guest: string
  setGuest: (name: string) => void
  /** They gave the hotel with their own name, so nothing asks for it again. */
  known: boolean
  setKnown: (known: boolean) => void
}

const Held = createContext<Place | null>(null)

export const NAME_LIMIT = 40
export const GUEST_LIMIT = 30

export function PlaceProvider({ start, children }: { start: Kind; children: React.ReactNode }) {
  const [kind, setKind] = useState<Kind>(start)
  const [typed, setTyped] = useState('')
  const [guest, setGuest] = useState('')
  const [known, setKnown] = useState(false)
  const value = useMemo(
    () => ({
      kind,
      words: WORDS[kind],
      pick: (next: Kind) => {
        setKind(next)
        if (location.pathname !== WORDS[next].path) history.replaceState(null, '', WORDS[next].path)
      },
      typed,
      name: typed.trim() || WORDS[kind].empty,
      setTyped,
      guest,
      setGuest,
      known,
      setKnown,
    }),
    [kind, typed, guest, known],
  )
  return <Held.Provider value={value}>{children}</Held.Provider>
}

export function usePlace(): Place {
  const place = useContext(Held)
  if (!place) throw new Error('usePlace is for the landing page only')
  return place
}
