// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Contact.tsx: the last part, where every ask on the page leads. WhatsApp,
 * a call and an email, each one press away, and under them a session to book.
 *
 * Booking writes the message for them: in WhatsApp when there is a number
 * (contact.ts), otherwise in their email. They send it themselves. The country
 * opens on theirs (/api/country) and stays theirs to change.
 *
 * Why: Anthony, 2027-01-02: "give them 1 button, contacts ... they can talk to
 * us as quickly as possible", because we set each place up with them.
 *
 * Never: say the message was sent. Only they can send it. No price here yet.
 */
'use client'

import { useEffect, useState } from 'react'
import { countryCode, countryNames } from '@amara/shared'
import { email, HELLO, PHONE, spoken, whatsApp } from './contact'
import { Name } from './Name'
import { usePlace, NAME_LIMIT } from './place'
import frame from './frame.module.css'
import styles from './contact.module.css'

const HI = 'Hello, I would like to know more about amaraGUEST.'
const WAYS = [
  ...(PHONE
    ? ([
        [
          'WhatsApp',
          spoken(PHONE),
          whatsApp(PHONE, HI),
          <path
            key="w"
            d="M3.5 20.5l1.3-4.4a8.3 8.3 0 1 1 3.2 3.1zM9 8.2c-.3 3.4 3 6.8 6.6 6.6l.9-1.8-2.2-1.2-1 1c-1.2-.5-2-1.4-2.5-2.5l1-1-1.2-2.2z"
          />,
        ],
        [
          'Call us',
          spoken(PHONE),
          `tel:${PHONE}`,
          <path
            key="c"
            d="M21 16.5v3a1.8 1.8 0 0 1-2 1.8A17.5 17.5 0 0 1 2.7 5a1.8 1.8 0 0 1 1.8-2h3l1.7 4.3-2 1.6a14 14 0 0 0 7.9 7.9l1.6-2z"
          />,
        ],
      ] as const)
    : []),
  [
    'Email us',
    HELLO,
    email('amaraGUEST', HI),
    <path key="e" d="M3 5.5h18v13H3zM3.5 6l8.5 7 8.5-7" />,
  ],
] as const
const KINDS = ['Hotel', 'Restaurant', 'Both'] as const

export function Contact() {
  const { typed, setTyped, name, guest } = usePlace()
  // Their name from the key card, until they write another here.
  const [own, setOwn] = useState<string | null>(null)
  const who = own ?? guest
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
      `I would like to book a session about amaraGUEST for ${typed.trim()}${where ? `, ${where}` : ''}.`,
      `It is a ${kind === 'Both' ? 'hotel with a restaurant' : kind.toLowerCase()}.`,
      '',
      who.trim(),
    ]
    const words = lines.join('\n')
    location.href = PHONE ? whatsApp(PHONE, words) : email(`A session for ${typed.trim()}`, words)
    setMissing(false)
    setOpened(true)
  }

  return (
    <section className={styles.contact} id="contact">
      <div className={styles.photo} data-pic="" aria-hidden="true" />
      <div className={styles.in}>
        <h2 data-r>
          Let us show you{' '}
          <em className={name.length > 14 ? styles.long : undefined}>
            {typed.trim() ? name : 'your hotel'}
          </em>{' '}
          on <Name />.
        </h2>
        <p className={frame.lead} data-r>
          Talk to us now and we set your place up with you: your rooms, your menu and your team.
        </p>
        <ul className={styles.ways}>
          {WAYS.map(([words, value, href, drawing]) => (
            <li key={words}>
              <a href={href}>
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                  {drawing}
                </svg>
                <span>
                  {words}
                  <b>{value}</b>
                </span>
              </a>
            </li>
          ))}
        </ul>
        <form className={styles.form} onSubmit={write} noValidate>
          <h3>Book a session</h3>
          <label>
            Your name
            <input
              value={who}
              autoComplete="name"
              maxLength={60}
              aria-invalid={(missing && !who.trim()) || undefined}
              onChange={(e) => setOwn(e.target.value)}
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
            Book my session
          </button>
          <p
            className={styles.after}
            role="status"
            data-missing={(missing && (!who.trim() || !typed.trim())) || undefined}
          >
            {missing && (!who.trim() || !typed.trim())
              ? 'Please fill in your name and the name of your place.'
              : opened
                ? 'Your message is ready. Press send there and we will write back.'
                : `This opens ${PHONE ? 'WhatsApp' : 'an email to us'}, already written. You press send.`}
          </p>
        </form>
      </div>
    </section>
  )
}
