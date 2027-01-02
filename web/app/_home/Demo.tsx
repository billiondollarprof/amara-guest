// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Demo.tsx: the last part. The owner looks at their own hotel's name and
 * asks for a demo.
 *
 * The form opens an email to hello@amaraguest.com, written out, which they
 * send themselves. The country opens on theirs (/api/country) and stays theirs
 * to change.
 *
 * Why: Anthony, 2027-01-02: "automatically just fill in your location ... But
 * it will still offer the option to select country".
 *
 * Never: say the message was sent. Only their own email can send it. No price
 * here yet (Anthony, same day).
 */
'use client'

import { useEffect, useState } from 'react'
import { countryCode, countryNames } from '@amara/shared'
import { usePlace, NAME_LIMIT } from './place'
import frame from './frame.module.css'
import styles from './demo.module.css'

export const HELLO = 'hello@amaraguest.com'
const KINDS = ['Hotel', 'Restaurant', 'Both'] as const

export function Demo() {
  const { typed, setTyped, name } = usePlace()
  const [who, setWho] = useState('')
  const [kind, setKind] = useState<string>(KINDS[0])
  const [country, setCountry] = useState('')
  const [all, setAll] = useState<{ code: string; name: string }[]>([])
  const [missing, setMissing] = useState(false)
  const [opened, setOpened] = useState(false)

  useEffect(() => {
    let here = true
    void (async () => {
      const found = await fetch('/api/country')
        .then((r) => (r.ok ? r.json() : null))
        .then((body: { country?: unknown } | null) => countryCode(body?.country))
        .catch(() => null)
      if (!here) return
      setAll(countryNames())
      // Their own choice, if they were quicker, is kept.
      if (found) setCountry((chosen) => chosen || found)
    })()
    return () => {
      here = false
    }
  }, [])

  const write = (e: React.FormEvent) => {
    e.preventDefault()
    if (!typed.trim() || !who.trim()) {
      setMissing(true)
      // The first empty box, so they need not look for it.
      const empty = who.trim() ? 1 : 0
      e.currentTarget.querySelectorAll<HTMLInputElement>('input')[empty]?.focus()
      return
    }
    const where = all.find((c) => c.code === country)?.name
    const lines = [
      'Hello,',
      '',
      `I would like to see AmaraGuest for ${typed.trim()}${where ? `, ${where}` : ''}.`,
      `It is a ${kind === 'Both' ? 'hotel with a restaurant' : kind.toLowerCase()}.`,
      '',
      who.trim(),
    ]
    const subject = encodeURIComponent(`A demo for ${typed.trim()}`)
    location.href = `mailto:${HELLO}?subject=${subject}&body=${encodeURIComponent(lines.join('\r\n'))}`
    setMissing(false)
    setOpened(true)
  }

  return (
    <section className={styles.demo} id="demo">
      <div className={styles.photo} aria-hidden="true" />
      <div className={styles.in}>
        <h2 data-r>
          Let us show you{' '}
          <em className={name.length > 14 ? styles.long : undefined}>
            {typed.trim() ? name : 'your hotel'}
          </em>{' '}
          on AmaraGuest.
        </h2>
        <p className={frame.lead} data-r>
          We open it with your rooms and your menu in it, and you try it yourself.
        </p>
        <form className={styles.form} onSubmit={write} noValidate data-r>
          <label>
            Your name
            <input
              value={who}
              autoComplete="name"
              maxLength={60}
              aria-invalid={(missing && !who.trim()) || undefined}
              onChange={(e) => setWho(e.target.value)}
            />
          </label>
          <label>
            Hotel or restaurant
            <input
              value={typed}
              autoComplete="organization"
              maxLength={NAME_LIMIT}
              aria-invalid={(missing && !typed.trim()) || undefined}
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          <label>
            Country
            <select value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="">Choose your country</option>
              {all.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>What do you run?</legend>
            <div>
              {KINDS.map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                  {k}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="submit" className={`${frame.button} ${styles.send}`}>
            Ask for my demo
          </button>
          <p
            className={styles.after}
            role="status"
            data-missing={(missing && (!who.trim() || !typed.trim())) || undefined}
          >
            {missing && (!who.trim() || !typed.trim())
              ? 'Please fill in your name and the name of your place.'
              : opened
                ? 'Your email is ready. Press send there and we will write back.'
                : 'This opens an email to us, already written. You press send.'}{' '}
            <a href={`mailto:${HELLO}`}>{HELLO}</a>
          </p>
        </form>
      </div>
    </section>
  )
}
