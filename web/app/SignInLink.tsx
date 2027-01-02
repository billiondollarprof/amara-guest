// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * SignInLink.tsx: Sign in on the landing page.
 *
 * Why: the landing page is on amaraguest.com and the app on
 * app.amaraguest.com (shared/src/addresses.ts), so a phone can keep the app
 * without the landing page. On testing both are on one address.
 *
 * Never: open the app inside amaraguest.com.
 */
'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { appAddress } from '@amara/shared'
import styles from './page.module.css'

export function SignInLink() {
  const [href, setHref] = useState('/sign-in/')
  useEffect(() => {
    const app = appAddress(location.origin)
    if (app !== location.origin) void Promise.resolve().then(() => setHref(`${app}/sign-in/`))
  }, [])
  return (
    <Link className={styles.signIn} href={href} prefetch={false}>
      Sign in
    </Link>
  )
}
