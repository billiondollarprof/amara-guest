// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * menu/Departments.tsx: the hotel's Kitchen and Bar, each with its name
 * (the Bar may be called the Lounge) and the number a guest dials from the
 * room phone (BOOKINGS-AND-BILLS.md section 9). Admin access changes them;
 * everyone else sees them.
 *
 * Why: the TV shows a tile for each, and its number at the top of its menu.
 *
 * Admin access also says whether each may take payment for what it sells
 * (section 6), with the advice beside it: the front desk is cleaner.
 *
 * Never: save a number that is not digits (set_department refuses it too).
 */
'use client'

import { useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { setDepartment, setDepartmentPays, type Department } from '@/lib/menu/departments'
import styles from '@/lib/ui/panels.module.css'
import own from './menu.module.css'

type Props = {
  db: SupabaseClient
  venueId: string
  departments: Department[]
  canEdit: boolean
  onSaved: (next: Department) => void
}

function Row({
  db,
  venueId,
  dep,
  canEdit,
  onSaved,
}: Omit<Props, 'departments'> & { dep: Department }) {
  const [name, setName] = useState(dep.name)
  const [dial, setDial] = useState(dep.dial ?? '')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  // Saved as it is ticked: the tick shows what the database holds.
  const [paying, setPaying] = useState(false)
  async function pays(on: boolean) {
    setPaying(true)
    setProblem(null)
    const answer = await setDepartmentPays(db, venueId, dep.job, on)
    setPaying(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    onSaved({ ...dep, takes_payment: on })
  }
  const id = `dep-${dep.job}`
  const changed = name !== dep.name || dial !== (dep.dial ?? '')

  async function save(event: React.FormEvent) {
    event.preventDefault()
    const tidy = name.replace(/\s+/g, ' ').trim()
    if (!tidy) return setProblem('Please give it a name, up to 30 letters.')
    const digits = dial.replace(/\s/g, '')
    if (digits && !/^[0-9*#]{1,8}$/.test(digits))
      return setProblem('The number to dial is digits only, up to 8.')
    setBusy(true)
    setProblem(null)
    const answer = await setDepartment(db, venueId, dep.job, tidy, digits)
    setBusy(false)
    if (answer.problem !== null) return setProblem(answer.problem)
    setSaved(true)
    setName(tidy)
    setDial(digits)
    onSaved({ ...dep, name: tidy, dial: digits || null })
  }

  return (
    <form onSubmit={save} noValidate aria-label={dep.job === 'bar' ? 'The bar' : 'The kitchen'}>
      <p className={styles.floor}>{dep.job === 'bar' ? 'Drinks' : 'Food'}</p>
      <div className={styles.row}>
        <div>
          <label className={styles.label} htmlFor={`${id}-name`}>
            Name
          </label>
          <input
            id={`${id}-name`}
            className={styles.field}
            value={name}
            maxLength={30}
            disabled={!canEdit}
            onChange={(e) => {
              setSaved(false)
              setProblem(null)
              setName(e.target.value)
            }}
          />
        </div>
        <div>
          <label className={styles.label} htmlFor={`${id}-dial`}>
            Number to dial
          </label>
          <input
            id={`${id}-dial`}
            className={styles.field}
            value={dial}
            inputMode="tel"
            maxLength={8}
            placeholder="2"
            disabled={!canEdit}
            onChange={(e) => {
              setSaved(false)
              setProblem(null)
              setDial(e.target.value)
            }}
          />
        </div>
      </div>
      <label className={own.pays}>
        <input
          type="checkbox"
          checked={dep.takes_payment ?? false}
          disabled={!canEdit || paying}
          onChange={(e) => void pays(e.target.checked)}
        />
        <span>Takes payment for what it sells</span>
      </label>
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className={styles.saved} role="status">
          Saved.
        </p>
      )}
      {canEdit && changed && (
        <button className={styles.primary} type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      )}
    </form>
  )
}

export function Departments({ db, venueId, departments, canEdit, onSaved }: Props) {
  return (
    <section className={styles.panel} aria-label="Departments">
      <h2 className={styles.panelTitle}>Departments</h2>
      <p className={styles.quiet}>
        Each has its own menu and its own tile on the TVs. Orders go to the one that sells it.
      </p>
      {departments.map((dep) => (
        <Row
          key={dep.job}
          db={db}
          venueId={venueId}
          dep={dep}
          canEdit={canEdit}
          onSaved={onSaved}
        />
      ))}
      <p className={`${styles.quiet} ${own.advice}`}>
        Letting every payment pass through the front desk is cleaner: one place holds the money.
        What a department does not collect, the front desk does.
      </p>
      {!canEdit && <p className={styles.quiet}>Only someone with admin access can change these.</p>}
    </section>
  )
}
