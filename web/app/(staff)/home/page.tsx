// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/page.tsx: where staff land once signed in and unlocked. A new owner
 * sets up their venue here; after that it shows the venue: Rooms and the
 * details guests are told.
 *
 * Why: one screen for the venue, with tabs, so moving between Rooms and
 * details never reloads the page.
 *
 * Never: show anything to somebody not ready; they go back to sign in.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { placeWord } from '@amara/shared'
import { useAuth } from '@/lib/auth/session'
import { myVenues, type MyVenue } from '@/lib/venues/data'
import { DetailsPanel } from './DetailsPanel'
import { RoomsPanel } from './RoomsPanel'
import { SetupVenue } from './SetupVenue'
import styles from './home.module.css'

type Tab = 'rooms' | 'details'

export default function HomePage() {
  const { status, client, userId, lock, signOut } = useAuth()
  const router = useRouter()
  const [venues, setVenues] = useState<MyVenue[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [chosen, setChosen] = useState(0)
  const [tab, setTab] = useState<Tab>('rooms')

  useEffect(() => {
    if (status !== 'ready' && status !== 'loading') router.replace('/sign-in/')
  }, [status, router])

  // ===== 1. Which venues this person works at ===============================
  const load = useCallback(async () => {
    if (!client || !userId) return
    const answer = await myVenues(client, userId)
    if (answer.problem !== null) setProblem(answer.problem)
    else {
      setProblem(null)
      setVenues(answer.data)
    }
  }, [client, userId])

  useEffect(() => {
    if (status === 'ready') void Promise.resolve().then(load)
  }, [status, load])

  if (status !== 'ready' || !client) return null
  const mine = venues?.[chosen] ?? null
  const canEdit = mine?.role === 'owner' || mine?.role === 'manager'

  // ===== 2. The frame =======================================================
  return (
    <>
      <header className={styles.bar}>
        <div>
          <span className={styles.barMark}>Amara Guest</span>
          <h1 className={styles.barName}>{mine ? mine.venue.name : 'Welcome'}</h1>
        </div>
        <div className={styles.barActions}>
          <button type="button" className={styles.barButton} onClick={lock}>
            Lock
          </button>
          <button type="button" className={styles.barButton} onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </header>
      <main className={styles.main}>
        {problem && (
          <p className={styles.problem} role="alert">
            {problem}{' '}
            <button type="button" className={styles.link} onClick={() => void load()}>
              Try again
            </button>
          </p>
        )}
        {!venues && !problem && <p className={styles.quiet}>Loading…</p>}
        {venues && venues.length === 0 && <SetupVenue db={client} onCreated={() => void load()} />}
        {venues && venues.length > 1 && (
          <div className={styles.choices} role="radiogroup" aria-label="Venue">
            {venues.map((v, i) => (
              <button
                key={v.venue.id}
                type="button"
                role="radio"
                aria-checked={i === chosen}
                className={`${styles.choice} ${i === chosen ? styles.choiceOn : ''}`}
                onClick={() => setChosen(i)}
              >
                {v.venue.name}
              </button>
            ))}
          </div>
        )}
        {mine && (
          <>
            <nav className={styles.tabs} aria-label="Venue sections">
              {(['rooms', 'details'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-current={tab === t ? 'page' : undefined}
                  className={`${styles.tab} ${tab === t ? styles.tabOn : ''}`}
                  onClick={() => setTab(t)}
                >
                  {t === 'rooms'
                    ? placeWord(mine.venue.kind)[0]?.toUpperCase() +
                      placeWord(mine.venue.kind).slice(1)
                    : 'Details'}
                </button>
              ))}
            </nav>
            {tab === 'rooms' && (
              <RoomsPanel
                key={mine.venue.id}
                db={client}
                venueId={mine.venue.id}
                kind={mine.venue.kind}
                canEdit={canEdit}
              />
            )}
            {tab === 'details' && (
              <DetailsPanel
                key={mine.venue.id}
                db={client}
                venue={mine.venue}
                canEdit={canEdit}
                onSaved={(venue) =>
                  setVenues((now) =>
                    (now ?? []).map((v) => (v.venue.id === venue.id ? { ...v, venue } : v)),
                  )
                }
              />
            )}
          </>
        )}
      </main>
    </>
  )
}
