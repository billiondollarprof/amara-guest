// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * in-house/ChargeForm.tsx: put what the guest took on their bill, as many
 * things as they took: where each came from (kitchen, bar, laundry,
 * services), what it was, and the price. Each is added to a list with its
 * total; one tap puts the whole list on the bill.
 *
 * Why: Anthony, 2026-12-16 (HOTEL-OPS.md item 2): whatever a guest takes
 * is recorded against them, and check out waits until it is paid. And
 * 2026-12-23: "when you add one thing to the bill, it should not take you
 * back to the breakdown. It should still show you to add more." Pick, never
 * type, except the price.
 *
 * Never: put a list on twice for one tap, or half of it (the database takes
 * all of it or none); drop what is typed but not yet added to the list.
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { currencySymbol, formatPrice, parsePrice } from '@amara/shared'
import { addCharges, AREAS, USUAL, type Area, type NewCharge } from '@/lib/stays/charges'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Cut } from '@/lib/ui/Cut'
import styles from '@/lib/ui/panels.module.css'
import own from './inhouse.module.css'

// One go takes this many; the database says the same.
const MOST = 20

type Props = {
  db: SupabaseClient
  stayId: string
  guestName: string
  currency: string
  onDone: (line: string) => void
  onCancel: () => void
}

export function ChargeForm({ db, stayId, guestName, currency, onDone, onCancel }: Props) {
  const [list, setList] = useState<NewCharge[]>([])
  const [area, setArea] = useState<Area>('kitchen')
  const [what, setWhat] = useState('')
  const [other, setOther] = useState(false)
  const [amount, setAmount] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [ready, setReady] = useState<NewCharge[] | null>(null)
  const money = (minor: number) => formatPrice(minor, currency)
  const sum = (rows: NewCharge[]) => rows.reduce((n, c) => n + c.amountMinor, 0)
  const areaWord = new Map(AREAS.map((a) => [a.key, a.label]))
  const empty = !what.trim() && !amount.trim()

  // ===== 1. What is in the boxes, checked ======================================
  function read(): NewCharge | null {
    const name = what.replace(/\s+/g, ' ').trim()
    const minor = parsePrice(amount)
    if (!name) setProblem('Please pick what it was.')
    else if (typeof minor === 'string') setProblem(minor)
    else if (!minor) setProblem('Please type the price.')
    else return { what: name, area, amountMinor: minor }
    return null
  }

  function addToList() {
    const one = read()
    if (!one) return
    if (list.length >= MOST) return setProblem(`That is ${MOST} things. Put these on first.`)
    setList([...list, one])
    setWhat('')
    setOther(false)
    setAmount('')
    setProblem(null)
  }

  // ===== 2. The whole list, with what is still in the boxes ====================
  function save(event: React.FormEvent) {
    event.preventDefault()
    let all = list
    if (!empty || list.length === 0) {
      const one = read()
      if (!one) return
      all = [...list, one]
    }
    if (all.length > MOST) return setProblem(`Please put on ${MOST} things at most at once.`)
    setProblem(null)
    setReady(all)
  }

  return (
    <form onSubmit={save} noValidate aria-label="Add to the bill">
      {list.length > 0 && (
        <ul className={own.payments} aria-label="To go on the bill">
          {list.map((c, i) => (
            <li key={i}>
              <span className={own.ask}>
                <Cut className={own.one}>{c.what}</Cut>
                {areaWord.get(c.area) !== c.what && (
                  <span className={own.from}>{areaWord.get(c.area)}</span>
                )}
              </span>
              <span className={own.amount}>
                {money(c.amountMinor)}
                <button
                  type="button"
                  className={own.remove}
                  aria-label={`Take ${c.what} off this list`}
                  onClick={() => setList(list.filter((_, at) => at !== i))}
                >
                  Remove
                </button>
              </span>
            </li>
          ))}
          <li className={own.listTotal}>
            <span>Total</span>
            <span className={own.amount}>{money(sum(list))}</span>
          </li>
        </ul>
      )}
      <label className={styles.label} htmlFor="charge-from">
        From
      </label>
      <select
        id="charge-from"
        className={styles.field}
        value={area}
        onChange={(e) => {
          setArea(e.target.value as Area)
          if (!other) setWhat('')
        }}
      >
        {AREAS.map((a) => (
          <option key={a.key} value={a.key}>
            {a.label}
          </option>
        ))}
      </select>
      <label className={styles.label} htmlFor="charge-what">
        What it was
      </label>
      <select
        id="charge-what"
        className={styles.field}
        value={other ? 'other' : what}
        onChange={(e) => {
          setOther(e.target.value === 'other')
          setWhat(e.target.value === 'other' ? '' : e.target.value)
        }}
      >
        <option value="" disabled>
          Pick one
        </option>
        {USUAL[area].map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
        <option value="other">Other</option>
      </select>
      {other && (
        <input
          className={`${styles.field} ${own.otherDay}`}
          aria-label="Type what it was"
          value={what}
          maxLength={60}
          placeholder="Pepper soup"
          autoFocus
          onChange={(e) => setWhat(e.target.value)}
        />
      )}
      <label className={styles.label} htmlFor="charge-amount">
        Price ({currencySymbol(currency).trim()})
      </label>
      <input
        id="charge-amount"
        className={styles.field}
        inputMode="decimal"
        value={amount}
        maxLength={14}
        placeholder="12000"
        onChange={(e) => setAmount(e.target.value)}
      />
      <button type="button" className={own.addMore} onClick={addToList}>
        <span aria-hidden="true">+</span> Add another
      </button>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.windowActions}>
        <button type="button" className={styles.link} onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className={styles.primary}>
          Put on the bill
        </button>
      </div>
      {ready && (
        <ConfirmWindow
          title={
            ready.length === 1
              ? `Add ${ready[0]!.what}, ${money(ready[0]!.amountMinor)}?`
              : `Add ${ready.length} things, ${money(sum(ready))}?`
          }
          why={`${ready.length === 1 ? 'It goes' : 'They go'} on ${guestName}’s bill, in your name.`}
          action={ready.length === 1 ? 'Add it' : 'Add them'}
          doing="Adding…"
          run={async () => (await addCharges(db, stayId, ready)).problem}
          onDone={() => {
            const n = ready.length
            const first = ready[0]!
            const total = money(sum(ready))
            setReady(null)
            onDone(
              n === 1
                ? `${first.what}, ${total} added to the bill.`
                : `${n} things, ${total} added to the bill.`,
            )
          }}
          onCancel={() => setReady(null)}
        />
      )}
    </form>
  )
}
