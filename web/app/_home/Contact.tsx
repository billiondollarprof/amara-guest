// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Contact.tsx: the last part, where every ask on the page leads. WhatsApp,
 * a call and an email, each one press away, and under them a form that sends
 * itself to us (worker/src/contact.ts).
 *
 * If it cannot be sent, the same message opens in WhatsApp, already written.
 * The country opens on theirs (/api/country) and stays theirs to change.
 *
 * Why: Anthony, 2027-01-02: "give them 1 button, contacts ... they can talk to
 * us as quickly as possible", and "If they fill the form, automatically send
 * it", because we set each place up with them.
 *
 * Never: say it was sent before the server says so. No price here yet.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import { countryCode, countryNames } from '@amara/shared'
import { email, HELLO, PHONE, spoken, WHATSAPP, whatsApp } from './contact'
import { Name } from './Name'
import { usePlace, NAME_LIMIT } from './place'
import frame from './frame.module.css'
import styles from './contact.module.css'

const HI = 'Hello, I would like to know more about amaraGUEST.'
const WAYS = [
  [
    'WhatsApp',
    spoken(WHATSAPP),
    whatsApp(HI),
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
  [
    'Email us',
    HELLO,
    email('amaraGUEST', HI),
    <path key="e" d="M3 5.5h18v13H3zM3.5 6l8.5 7 8.5-7" />,
  ],
] as const
const KINDS = ['Hotel', 'Hotel with a restaurant', 'Restaurant', 'Lounge or bar'] as const
// The same test the server makes: an email, or a number of seven digits.
const canReach = (words: string) =>
  /^\S+@\S+\.[a-z]{2,}$/i.test(words) ||
  (/^[+\d][\d\s().-]*$/.test(words) && words.replace(/\D/g, '').length >= 7)
const FAULTS = [
  'Please type your name.',
  'Please type the name of your place.',
  'Please give us a phone number or an email we can answer.',
] as const
type State = 'write' | 'missing' | 'sending' | 'sent' | 'failed'

export function Contact() {
  const { words, typed, setTyped, name, guest } = usePlace()
  // Their name from the key card, until they write another here.
  const [own, setOwn] = useState<string | null>(null)
  const who = own ?? guest
  // What they run, as the page knows it, until they press another.
  const [chosen, setChosen] = useState<string | null>(null)
  const kind = chosen ?? words.form
  const [reach, setReach] = useState('')
  const [note, setNote] = useState('')
  const [country, setCountry] = useState('')
  const [all, setAll] = useState<{ code: string; name: string }[]>([])
  const [state, setState] = useState<State>('write')
  const trap = useRef<HTMLInputElement>(null)
  // What happened is brought to them: the form is gone, or there is another way.
  const thanks = useRef<HTMLDivElement & HTMLAnchorElement>(null)
  useEffect(() => {
    if (state === 'sent' || state === 'failed')
      thanks.current?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }, [state])
  const missing = state === 'missing'
  const gaps = [!who.trim(), !typed.trim(), !canReach(reach.trim())]
  const wrong = (i: number) => (missing && gaps[i]) || undefined
  const fault = (i: number) => wrong(i) && <small className={styles.fault}>{FAULTS[i]}</small>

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

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    if (state === 'sending') return
    const gap = gaps.indexOf(true)
    if (gap >= 0) {
      setState('missing')
      // The first empty box, so they need not look for it.
      const box = e.currentTarget.querySelectorAll<HTMLInputElement>('label input')[gap]
      box?.focus({ preventScroll: true })
      box?.scrollIntoView({ block: 'center' })
      return
    }
    setState('sending')
    const sent = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        name: who.trim(),
        place: typed.trim(),
        kind,
        country,
        reach: reach.trim(),
        note: note.trim(),
        website: trap.current?.value ?? '',
      }),
      signal: AbortSignal.timeout(20_000),
    })
      .then((r) => r.ok)
      .catch(() => false)
    setState(sent ? 'sent' : 'failed')
  }
  const where = all.find((c) => c.code === country)?.name
  const written = [
    `Hello, I would like to see amaraGUEST for ${typed.trim()}${where ? `, ${where}` : ''}.`,
    `What I run: ${kind}.`,
    `Reach me on ${reach.trim()}.`,
    ...(note.trim() ? [note.trim()] : []),
    who.trim(),
  ].join('\n')

  return (
    <section className={styles.contact} id="contact">
      <div className={styles.photo} data-pic="" aria-hidden="true" />
      <div className={styles.in}>
        <h2 data-r>
          Let us show you{' '}
          <em className={name.length > 14 ? styles.long : undefined}>
            {typed.trim() ? name : words.put}
          </em>{' '}
          on <Name />.
        </h2>
        <p className={frame.lead} data-r>
          Talk to us now and we set your place up with you: {words.setUp}.
        </p>
        <ul className={styles.ways}>
          {WAYS.map(([way, value, href, drawing]) => (
            <li key={way}>
              <a href={href}>
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                  {drawing}
                </svg>
                <span>
                  {way}
                  <b>{value}</b>
                </span>
              </a>
            </li>
          ))}
        </ul>
        {state === 'sent' ? (
          <div ref={thanks} className={styles.sent} role="status">
            <h3>Thank you, {who.trim().split(/\s+/)[0]}.</h3>
            <p>
              Your message has reached us.
              {reach.includes('@')
                ? ` We will write to you at ${reach.trim()}.`
                : ` We will call or message you on ${reach.trim()}.`}
            </p>
          </div>
        ) : (
          <form className={styles.form} onSubmit={(e) => void send(e)} noValidate>
            <h3>Ask us to show you</h3>
            <label>
              Your name
              <input
                value={who}
                autoComplete="name"
                maxLength={60}
                aria-invalid={wrong(0)}
                onChange={(e) => setOwn(e.target.value)}
              />
              {fault(0)}
            </label>
            <label>
              The name of your place
              <input
                value={typed}
                autoComplete="organization"
                maxLength={NAME_LIMIT}
                aria-invalid={wrong(1)}
                onChange={(e) => setTyped(e.target.value)}
              />
              {fault(1)}
            </label>
            <label>
              What do you run?
              <select value={kind} onChange={(e) => setChosen(e.target.value)}>
                {KINDS.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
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
            <label className={styles.whole}>
              Your phone or email
              <input
                value={reach}
                autoComplete="tel"
                autoCapitalize="none"
                maxLength={120}
                aria-invalid={wrong(2)}
                onChange={(e) => setReach(e.target.value)}
              />
              {fault(2)}
            </label>
            <label className={styles.whole}>
              Anything you want us to know
              <textarea
                rows={2}
                value={note}
                maxLength={1000}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {/* A box people never see. Only a bot fills it in. */}
            <div className={styles.trap} aria-hidden="true">
              <input ref={trap} name="website" tabIndex={-1} autoComplete="off" />
            </div>
            {state === 'failed' && (
              <a ref={thanks} className={`${frame.button} ${styles.send}`} href={whatsApp(written)}>
                Send it on WhatsApp
              </a>
            )}
            <button
              type="submit"
              className={`${frame.button} ${styles.send} ${state === 'failed' ? frame.glass : ''}`}
              disabled={state === 'sending'}
            >
              {state === 'sending' ? 'Sending' : state === 'failed' ? 'Try again' : 'Send it to us'}
            </button>
            <p className={styles.after} role="status" data-failed={state === 'failed' || undefined}>
              {state === 'failed'
                ? 'It could not be sent just now. Your message is already written in WhatsApp.'
                : 'It comes straight to us, and we write back to you.'}
            </p>
          </form>
        )}
      </div>
    </section>
  )
}
