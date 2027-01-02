// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Bar.tsx: the bar at the top of the landing page, and its menu.
 *
 * On a phone: the name and the menu button. On a computer: the links in one
 * line. The demo link joins them only after the first screen, and leaves
 * again at the form, because Anthony does not want one button shown twice
 * (2027-01-02: "if your button is already on the hero, it should not be on
 * the nav bar").
 *
 * Never: a menu button on a computer.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import { SignInLink } from '../SignInLink'
import { onScroll } from './motion'
import { Wordmark } from './Wordmark'
import styles from './frame.module.css'

const LINKS = [
  ['#welcome', 'The welcome'],
  ['#concierge', 'Concierge'],
  ['#system', 'The system'],
  ['#inventory', 'Inventory'],
  ['#ai', 'AI'],
  ['#restaurants', 'Restaurants'],
  ['#privacy', 'Privacy'],
] as const

export function Bar() {
  const [past, setPast] = useState(false)
  const [asking, setAsking] = useState(false)
  const menu = useRef<HTMLDialogElement>(null)
  useEffect(
    () =>
      onScroll(() => {
        setPast(scrollY > innerHeight * 0.6)
        const form = document.getElementById('demo')
        setAsking(!!form && form.getBoundingClientRect().top < innerHeight * 0.6)
      }),
    [],
  )
  const close = () => menu.current?.close()
  return (
    <header className={styles.bar} data-past={past || undefined}>
      <a className={styles.home} href="#top" aria-label="AmaraGuest, top of the page">
        <Wordmark />
      </a>
      <nav className={styles.links} aria-label="This page">
        {LINKS.map(([href, words]) => (
          <a key={href} href={href}>
            {words}
          </a>
        ))}
        <SignInLink className={styles.signIn} />
        <a
          className={styles.askLink}
          href="#demo"
          data-show={(past && !asking) || undefined}
          tabIndex={past && !asking ? undefined : -1}
          aria-hidden={past && !asking ? undefined : true}
        >
          Book a demo
        </a>
      </nav>
      <button
        type="button"
        className={styles.burger}
        aria-label="Open the menu"
        onClick={() => menu.current?.showModal()}
      >
        <span />
        <span />
      </button>

      <dialog
        ref={menu}
        className={styles.menu}
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        <div className={styles.menuTop}>
          <Wordmark />
          <button type="button" className={styles.shut} aria-label="Close the menu" onClick={close}>
            <span />
            <span />
          </button>
        </div>
        <nav aria-label="Menu">
          {LINKS.map(([href, words], i) => (
            <a
              key={href}
              href={href}
              onClick={close}
              style={{ animationDelay: `${60 + i * 45}ms` }}
            >
              {words}
            </a>
          ))}
        </nav>
        <div className={styles.menuFoot}>
          <a className={styles.button} href="#demo" onClick={close}>
            Book a private demo
          </a>
          <SignInLink className={styles.quiet} />
        </div>
      </dialog>
    </header>
  )
}
