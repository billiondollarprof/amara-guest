// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/MoreMenu.tsx: the menu icon (three lines) at the right of the top
 * bar, and the list it opens: who is signed in, the places used less
 * (nav.ts, navFor), then the night look, Lock screen and Sign out.
 *
 * Why: request 35 (Anthony, 2026-12-14), the way Rhema's MainMenu works.
 *
 * Never: put a place used all day in here; those stay at the bottom.
 */
'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { currentLook, setLook, type Look } from '@/lib/look/look'
import { Icon } from '@/lib/ui/Icon'
import type { NavItem } from './nav'
import styles from './shell.module.css'

type Props = {
  items: NavItem[]
  initial: string
  email: string
  roleWords: string
  onLock: () => void
  onSignOut: () => void
}

export function MoreMenu({ items, initial, email, roleWords, onLock, onSignOut }: Props) {
  const [open, setOpen] = useState(false)
  // The look on this device (lib/look), read each time the menu opens.
  const [look, setLookShown] = useState<Look>('light')
  const box = useRef<HTMLDivElement | null>(null)
  const path = usePathname()

  // ===== 1. A tap outside, Escape, or moving to another screen shuts it =====
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  // ===== 2. The button and the list =====
  return (
    <div className={styles.moreWrap} ref={box}>
      <button
        type="button"
        className={styles.barButton}
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="more-menu"
        onClick={() => {
          setLookShown(currentLook())
          setOpen((now) => !now)
        }}
      >
        <Icon name="menu" size={20} />
      </button>
      {open && (
        <div className={styles.more} id="more-menu" role="menu" aria-label="Menu">
          <div className={styles.moreWho}>
            <span className={styles.avatar} aria-hidden="true">
              {initial}
            </span>
            <span className={styles.moreWhoWords}>
              <strong>{roleWords}</strong>
              {email && <span>{email}</span>}
            </span>
          </div>
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              role="menuitem"
              className={`${styles.moreItem} ${path === item.href ? styles.moreOn : ''}`}
              aria-current={path === item.href ? 'page' : undefined}
              onClick={() => setOpen(false)}
            >
              <Icon name={item.icon} size={20} />
              <span>{item.label}</span>
            </Link>
          ))}
          <hr className={styles.moreLine} />
          {/* The menu stays open, so the change is seen where it was asked for. */}
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={look === 'dark'}
            aria-label="Night look"
            className={styles.moreItem}
            onClick={() => {
              const next: Look = look === 'dark' ? 'light' : 'dark'
              setLook(next)
              setLookShown(next)
            }}
          >
            <Icon name="moon" size={20} />
            <span>Night look</span>
            <span className={styles.lookSwitch} aria-hidden="true" />
          </button>
          <button
            type="button"
            role="menuitem"
            className={styles.moreItem}
            onClick={() => {
              setOpen(false)
              onLock()
            }}
          >
            <Icon name="lock" size={20} />
            <span>Lock screen</span>
          </button>
          <button type="button" role="menuitem" className={styles.moreItem} onClick={onSignOut}>
            <Icon name="out" size={20} />
            <span>Sign out</span>
          </button>
        </div>
      )}
    </div>
  )
}
