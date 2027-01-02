// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/place.tsx: the name of the visitor's own hotel, held for the whole page.
 *
 * Why: a hotel owner types the name once, under the TV, and it is on the TV,
 * in the app, on the restaurant's screen and in the demo form (Anthony,
 * 2027-01-02: "something that would make me, as a manager of a hotel ... want
 * to know more").
 *
 * Never: send the name anywhere. It stays in this tab until they press send
 * in the demo form.
 */
'use client'

import { createContext, useContext, useMemo, useState } from 'react'

type Place = { typed: string; name: string; setTyped: (name: string) => void }

const Held = createContext<Place>({ typed: '', name: 'Your Hotel', setTyped: () => {} })

export const NAME_LIMIT = 28

export function PlaceProvider({ children }: { children: React.ReactNode }) {
  const [typed, setTyped] = useState('')
  const value = useMemo(() => ({ typed, name: typed.trim() || 'Your Hotel', setTyped }), [typed])
  return <Held.Provider value={value}>{children}</Held.Provider>
}

export const usePlace = () => useContext(Held)
