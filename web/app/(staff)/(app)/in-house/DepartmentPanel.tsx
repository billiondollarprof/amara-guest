// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/DepartmentPanel.tsx: In house as the kitchen or the bar sees it:
 * the guests staying now, found by name, room or phone, each with what they
 * still owe this department. Tap one to take an order or a payment.
 *
 * Why: Anthony, 2026-12-21 (REVIEW B6, B9): the guest rings, staff find them
 * in In house and pick from their own menu; each role sees its own side.
 *
 * Never: ask for the phone number, the room's price or the whole bill (the
 * database never gives them to a department); show another department's.
 */
'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { compareRooms, formatPrice } from '@amara/shared'
import { listDepartments, type Job } from '@/lib/menu/departments'
import { departmentGuests, type DepartmentGuest } from '@/lib/orders/data'
import { Cut } from '@/lib/ui/Cut'
import type { Venue } from '@/lib/venues/data'
import { DepartmentWindow } from './DepartmentWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

type Props = { db: SupabaseClient; venue: Venue; job: Job }

function owedWords(g: DepartmentGuest, currency: string) {
  if (g.owed_minor > 0)
    return { text: `${formatPrice(g.owed_minor, currency)} to pay`, look: own.owes }
  if (g.sold_minor > 0) return { text: 'Paid', look: own.paid }
  return { text: 'No orders yet', look: own.noPrice }
}

export function DepartmentPanel({ db, venue, job }: Props) {
  const [name, setName] = useState(job === 'bar' ? 'Bar' : 'Kitchen')
  const [guests, setGuests] = useState<DepartmentGuest[] | null>(null)
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<DepartmentGuest | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  // Only the answer to the last thing typed is drawn.
  const asked = useRef(0)

  // ===== 1. Load, and again as they type ===================================
  const load = useCallback(
    async (words: string) => {
      const mine = ++asked.current
      const answer = await departmentGuests(db, venue.id, job, words)
      if (mine !== asked.current) return
      setProblem(answer.problem)
      if (answer.problem === null)
        setGuests(answer.data.sort((a, b) => compareRooms(a.room, b.room)))
    },
    [db, venue.id, job],
  )
  useEffect(() => {
    const timer = setTimeout(() => void load(search), search ? 250 : 0)
    return () => clearTimeout(timer)
  }, [load, search])
  // The hotel's own name for this department (the Bar may be the Lounge).
  useEffect(() => {
    void listDepartments(db, venue.id).then((answer) => {
      const mine = answer.data?.find((d) => d.job === job)
      if (mine) setName(mine.name)
    })
  }, [db, venue.id, job])

  if (!guests && problem)
    return (
      <p className={styles.problem} role="alert">
        {problem}{' '}
        <button type="button" className={styles.link} onClick={() => void load(search)}>
          Try again
        </button>
      </p>
    )
  if (!guests) return <p className={styles.quiet}>Loading guests…</p>

  return (
    <>
      <section className={styles.panel} aria-label="Guests in house">
        <label className={`${styles.label} ${own.firstLabel}`} htmlFor="department-search">
          Find a guest
        </label>
        <input
          id="department-search"
          type="search"
          className={styles.field}
          value={search}
          placeholder="Name, room or whole phone number"
          autoComplete="off"
          onChange={(e) => setSearch(e.target.value)}
        />
        {problem && (
          <p className={styles.problem} role="alert">
            {problem}
          </p>
        )}
        {guests.length === 0 && (
          <p className={styles.quiet}>
            {search.trim()
              ? `Nobody in house matches “${search.trim()}”.`
              : 'Nobody is checked in right now.'}
          </p>
        )}
        <ul className={own.list}>
          {guests.map((g) => {
            const money = owedWords(g, venue.currency)
            return (
              <li key={g.stay_id}>
                <button type="button" className={own.guest} onClick={() => setOpen(g)}>
                  <span className={own.room}>{g.room}</span>
                  <span className={own.main}>
                    <Cut className={own.name}>{g.guest}</Cut>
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
        <DepartmentWindow
          db={db}
          venue={venue}
          job={job}
          name={name}
          guest={open}
          onChanged={() => void load(search)}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  )
}
