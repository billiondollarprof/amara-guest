// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/AreaCode.tsx: the code in the corner of a TV in the restaurant, the
 * gym or the lobby, beside everything but the opening name, for a Private Opinion.
 *
 * Why: Anthony, 2026-12-30: an area's TV is not personal, so it has no
 * Concierge; "just the QR code."
 *
 * Never: cover a price or a dish's name (bottom right, over the picture).
 */
'use client'

import { useEffect, useState } from 'react'
import { AREA_CODE_WORDS } from '@amara/shared'
import { Monogram } from './Monogram'
import { QrCard } from './QrCard'
import { opinionsAddress } from './slides'
import styles from './area.module.css'

export function AreaCode({ venue, code }: { venue: string; code: string | null | undefined }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    void Promise.resolve().then(() => setUrl(opinionsAddress(location.origin, code)))
  }, [code])
  if (!code || !url) return null
  return (
    <aside className={styles.code} aria-label="Private Opinions">
      <QrCard
        value={url}
        label="QR code for Private Opinions"
        title={AREA_CODE_WORDS.title}
        line={AREA_CODE_WORDS.line}
        seal={<Monogram venue={venue} />}
      />
    </aside>
  )
}
