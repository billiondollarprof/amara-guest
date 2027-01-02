// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/place.tsx: the name of the visitor's own hotel, and their own
 * name once they check in, held for the whole page.
 *
 * Why: a hotel owner types the name once, on the key card or under the TV, and it is on the TV,
 * in the app, on the restaurant's screen and in the demo form (Anthony,
 * 2027-01-02: "something that would make me, as a manager of a hotel ... want
 * to know more").
 *
 * Never: send either name anywhere. They stay in this tab until they press send
 * in the demo form.
 */
'use client'

import { createContext, useContext, useMemo, useState } from 'react'

type Place = {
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

const Held = createContext<Place>({
  typed: '',
  name: 'Your Hotel',
  setTyped: () => {},
  guest: '',
  setGuest: () => {},
  known: false,
  setKnown: () => {},
})

export const NAME_LIMIT = 40
export const GUEST_LIMIT = 30

export function PlaceProvider({ children }: { children: React.ReactNode }) {
  const [typed, setTyped] = useState('')
  const [guest, setGuest] = useState('')
  const [known, setKnown] = useState(false)
  const value = useMemo(
    () => ({
      typed,
      name: typed.trim() || 'Your Hotel',
      setTyped,
      guest,
      setGuest,
      known,
      setKnown,
    }),
    [typed, guest, known],
  )
  return <Held.Provider value={value}>{children}</Held.Provider>
}

export const usePlace = () => useContext(Held)
