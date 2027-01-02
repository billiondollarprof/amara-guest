// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Bar.tsx: the bar at the top of the landing page, and its menu.
 *
 * A capsule of dark glass that floats over the page. On a computer it holds the
 * five things people look for, with a piece of gold light that slides to the
 * part they are in. The menu button opens a panel from the right, slowly, and
 * the page stays in sight beside it (Anthony, 2027-01-02: "it should not cover
 * the entire screen ... an animated, slowly opened menu ... by the side").
 *
 * The contact link joins the bar only after the first screen, and leaves again at
 * the form, because he does not want one button shown twice.
 *
 * Never: cover the whole page with the menu.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import { SignInLink } from '../SignInLink'
import { onScroll, still } from './motion'
import { KindPick } from './KindPick'
import { usePlace } from './place'
import { Wordmark } from './Wordmark'
import frame from './frame.module.css'
import styles from './bar.module.css'

const LEAVING = 420

export function Bar() {
  const { kind, words, pick } = usePlace()
  const all = words.links
  const [past, setPast] = useState(false)
  const [asking, setAsking] = useState(false)
  const [here, setHere] = useState('')
  const menu = useRef<HTMLDialogElement>(null)
  const links = useRef<HTMLDivElement>(null)

  useEffect(
    () =>
      onScroll(() => {
        setPast(scrollY > innerHeight * 0.6)
        const top = (id: string) => document.querySelector(id)?.getBoundingClientRect().top ?? 9e9
        setAsking(top('#contact') < innerHeight * 0.6)
        const passed = all.filter(([id]) => top(id) < innerHeight * 0.45)
        setHere(top('#contact') < innerHeight * 0.45 ? '' : (passed.at(-1)?.[0] ?? ''))
      }),
    [all],
  )

  // The light sits behind the link they are on, or the one they point at.
  const shine = (to: Element | null | undefined) => {
    const box = links.current
    if (!box) return
    box.toggleAttribute('data-lit', !!to)
    if (!(to instanceof HTMLElement)) return
    box.style.setProperty('--at', `${to.offsetLeft}px`)
    box.style.setProperty('--long', `${to.offsetWidth}px`)
  }
  const rest = () => shine(links.current?.querySelector('[aria-current]'))
  useEffect(rest, [here, all])

  const close = () => {
    const panel = menu.current
    if (!panel?.open) return
    if (still()) {
      panel.close()
      return
    }
    panel.setAttribute('data-leaving', '')
    setTimeout(() => {
      panel.removeAttribute('data-leaving')
      panel.close()
    }, LEAVING)
  }
  const ask = past && !asking
  return (
    <header className={styles.bar} data-past={past || undefined}>
      <div className={styles.glass}>
        <a className={styles.home} href="#top" aria-label="amaraGUEST, top of the page">
          <Wordmark size={34} />
        </a>
        <nav className={styles.links} aria-label="This page">
          <div ref={links} onPointerLeave={rest}>
            {all.slice(0, -1).map(([href, label]) => (
              <a
                key={href}
                href={href}
                aria-current={here === href ? 'location' : undefined}
                onPointerEnter={(e) => shine(e.currentTarget)}
              >
                {label}
              </a>
            ))}
          </div>
        </nav>
        <div className={styles.end}>
          <a
            className={styles.askLink}
            href="#contact"
            data-show={ask || undefined}
            tabIndex={ask ? undefined : -1}
            aria-hidden={ask ? undefined : true}
          >
            Contact us
          </a>
          <SignInLink className={styles.signIn} />
          <button
            type="button"
            className={styles.burger}
            aria-label="Open the menu"
            onClick={() => menu.current?.showModal()}
          >
            <span />
            <span />
          </button>
        </div>
      </div>

      <dialog
        ref={menu}
        className={styles.menu}
        aria-label="Menu"
        onClick={(e) => e.target === e.currentTarget && close()}
        onCancel={(e) => {
          e.preventDefault()
          close()
        }}
      >
        <div className={styles.menuTop}>
          <span>Menu</span>
          <button type="button" className={frame.shut} aria-label="Close the menu" onClick={close}>
            <span />
            <span />
          </button>
        </div>
        <div className={styles.menuKind}>
          <span>Show me the page for a</span>
          <KindPick
            kind={kind}
            onPick={(next) => {
              pick(next)
              scrollTo({ top: 0, behavior: 'instant' })
            }}
          />
        </div>
        <nav aria-label="Menu">
          {all.map(([href, label], i) => (
            <a
              key={href}
              href={href}
              onClick={close}
              aria-current={here === href ? 'location' : undefined}
              style={{ animationDelay: `${180 + i * 60}ms` }}
            >
              {label}
            </a>
          ))}
        </nav>
        <div className={styles.menuFoot}>
          <a className={frame.button} href="#contact" onClick={close}>
            Contact us
          </a>
          <SignInLink className={`${frame.button} ${frame.glass}`} />
        </div>
      </dialog>
    </header>
  )
}
