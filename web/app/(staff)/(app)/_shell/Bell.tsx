// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/Bell.tsx: the bell in the top bar, with how many requests are
 * waiting for this person's job. It opens Requests.
 *
 * Why: Anthony, 2026-12-18 (HOME-SCREEN.md): "The notification bell
 * carries them as well", so a request is seen from every screen.
 *
 * Never: count requests for another job (lib/requests/waiting.tsx keeps
 * only this person's); show a dot for nothing.
 */
'use client'

import Link from 'next/link'
import { Icon } from '@/lib/ui/Icon'
import { useWaiting } from '@/lib/requests/waiting'
import styles from './bell.module.css'

export function Bell() {
  const { mine } = useWaiting()
  const count = mine.length
  const words =
    count === 0 ? 'Requests: none waiting for you' : `Requests: ${count} waiting for you`
  return (
    <Link href="/requests/" className={styles.bell} aria-label={words} title={words}>
      <Icon name="bell" size={20} />
      {count > 0 && (
        <span className={styles.count} aria-hidden="true">
          {count > 99 ? '99+' : count}
        </span>
      )}
    </Link>
  )
}
