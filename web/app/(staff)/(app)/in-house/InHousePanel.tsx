// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/InHousePanel.tsx: the guests in house, searchable by name, room
 * or phone, room by room, each with what they still owe. Tap one to open
 * their stay.
 *
 * Why: Anthony, 2026-12-14: search the guests checked in now, tap one to
 * see phone, check in, expected checkout, change the checkout, take
 * payments, and see how much was collected.
 *
 * Never: show another venue's guests (RLS); hide that a guest owes money.
 */
'use client'

import { useEffect, useMemo, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { compareRooms, formatPrice } from '@amara/shared'
import type { Venue } from '@/lib/venues/data'
import { GuestWindow } from './GuestWindow'
import { dayWords, useInHouse, type GuestInHouse } from './useInHouse'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'
import { Cut } from '@/lib/ui/Cut'

type Props = { db: SupabaseClient; venue: Venue; canEdit: boolean; canDesk?: boolean }

// What a guest's row says about money.
function owedWords(g: GuestInHouse, currency: string) {
  if (g.bill.owedMinor === null) return { text: 'No price yet', look: own.noPrice }
  if (g.bill.owedMinor === 0) return { text: 'Paid', look: own.paid }
  return { text: `${formatPrice(g.bill.owedMinor, currency)} to pay`, look: own.owes }
}

export function InHousePanel({ db, venue, canEdit, canDesk = true }: Props) {
  const { loading, problem, guests, reload } = useInHouse(db, venue)
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [left, setLeft] = useState<string | null>(null)

  // Home links here with ?stay=<id> to open one guest straight away.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('stay')
    if (id) void Promise.resolve().then(() => setOpenId(id))
  }, [])

  const shown = useMemo(() => {
    const words = search.trim().toLowerCase()
    // "0803 123 4567" finds "+2348031234567": drop the leading 0 typed locally.
    const digits = words.replace(/\D/g, '').replace(/^0+/, '')
    return guests
      .filter((g) => {
        if (!words) return true
        if (g.stay.guest.name.toLowerCase().includes(words)) return true
        if ((g.room?.number ?? '').toLowerCase().includes(words)) return true
        return digits.length >= 3 && (g.stay.guest.phone ?? '').includes(digits)
      })
      .sort((a, b) => compareRooms(a.room?.number ?? '', b.room?.number ?? ''))
  }, [guests, search])

  const open = guests.find((g) => g.stay.id === openId) ?? null
  const collected = guests.reduce((sum, g) => sum + g.bill.collectedMinor, 0)
  const owed = guests.reduce((sum, g) => sum + (g.bill.owedMinor ?? 0), 0)

  if (problem && loading)
    return (
      <p className={styles.problem} role="alert">
        {problem}
      </p>
    )
  if (loading) return <p className={styles.quiet}>Loading guests…</p>

  return (
    <>
      <section className={styles.panel} aria-label="Guests in house">
        <div className={own.summary}>
          <div>
            <span className={own.figure}>{guests.length}</span>
            <span className={own.figureLabel}>{guests.length === 1 ? 'guest' : 'guests'} in</span>
          </div>
          <div>
            <span className={own.figure}>{formatPrice(collected, venue.currency) || '0'}</span>
            <span className={own.figureLabel}>collected</span>
          </div>
          <div>
            <span className={`${own.figure} ${owed > 0 ? own.due : ''}`}>
              {formatPrice(owed, venue.currency) || '0'}
            </span>
            <span className={own.figureLabel}>still to pay</span>
          </div>
        </div>
        {left && (
          <p className={styles.saved} role="status">
            {left}
          </p>
        )}
        <label className={styles.label} htmlFor="in-house-search">
          Find a guest
        </label>
        <input
          id="in-house-search"
          type="search"
          className={styles.field}
          value={search}
          placeholder="Name, room or phone"
          autoComplete="off"
          onChange={(e) => setSearch(e.target.value)}
        />
        {guests.length === 0 && <p className={styles.quiet}>Nobody is checked in right now.</p>}
        {guests.length > 0 && shown.length === 0 && (
          <p className={styles.quiet}>Nobody in house matches “{search.trim()}”.</p>
        )}
        <ul className={own.list}>
          {shown.map((g) => {
            const money = owedWords(g, venue.currency)
            return (
              <li key={g.stay.id}>
                <button
                  type="button"
                  className={own.guest}
                  onClick={() => {
                    setLeft(null)
                    setOpenId(g.stay.id)
                  }}
                >
                  <span className={own.room}>{g.room?.number ?? '?'}</span>
                  <span className={own.main}>
                    <Cut className={own.name}>{g.stay.guest.name}</Cut>
                    <Cut className={own.meta}>
                      {g.stay.expected_checkout
                        ? `Due out ${dayWords(g.stay.expected_checkout)}`
                        : 'Checkout day not set'}
                    </Cut>
                    <span className={`${money.look} ${own.inMain}`}>{money.text}</span>
                  </span>
                  <span className={`${money.look} ${own.onSide}`}>{money.text}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>
      {open && (
        <GuestWindow
          db={db}
          venue={venue}
          guest={open}
          canEdit={canEdit}
          canDesk={canDesk}
          onChanged={() => void reload()}
          onCheckedOut={(name) => {
            setOpenId(null)
            setLeft(`${name} is checked out. The room is free.`)
            if (window.location.search) window.history.replaceState(null, '', '/in-house/')
            void reload()
          }}
          onClose={() => {
            setOpenId(null)
            if (window.location.search) window.history.replaceState(null, '', '/in-house/')
          }}
        />
      )}
    </>
  )
}
